import { fileURLToPath } from "node:url";
import pg from "pg";

type Queryable = { query: (text: string, values?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> };

// `$1` is the date before which secret tokens are considered leaked (or null):
// regenerable tokens are replaced, the others are not copied.
// A token without a creation date cannot be proven recent: it counts as leaked.
const exposed = (column: string) => `($1::timestamptz is not null and (${column} is null or ${column} < $1))`;
const fresh = `replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`;
const live = `c.deleted_at is null and exists (select 1 from auth.users o where o.id = c.owner_uid and o.deleted_at is null)`;
// A link outlives its creator's access in the old application; it must not be copied then.
const stillHasAccess = (uid: string) => `(${uid} = c.owner_uid or exists (
  select 1 from public.shared_calendars s join auth.users r on r.id = s.receiver_uid
  where s.calendar_id = c.id and s.receiver_uid = ${uid} and s.deleted_at is null and s.accepted_at is not null
    and r.deleted_at is null))`;
const account = (alias: string) =>
  `${alias}.deleted_at is null and ${alias}.email is not null and not coalesce(${alias}.is_anonymous, false)`;

/**
 * One entry per target table, in dependency order. Each query runs on the Supabase
 * database and returns rows shaped like the target table; rows in the trash of the
 * old application (`deleted_at`) and rows without a valid parent are left behind.
 */
const steps: [table: string, query: string][] = [
  ["user", `
    select u.id, lower(u.email) as email, u.email_confirmed_at is not null as email_verified,
           coalesce(nullif(p.display_name, ''), u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '') as name,
           coalesce(p.photo_url, u.raw_user_meta_data->>'avatar_url') as image, u.created_at, u.updated_at
    from auth.users u left join public.users p on p.id = u.id where ${account("u")}`],
  ["account", `
    select u.id::text as account_id, 'credential' as provider_id, u.id as user_id, u.encrypted_password as password,
           u.created_at, u.updated_at
    from auth.users u where ${account("u")} and coalesce(u.encrypted_password, '') <> ''
    union all
    select coalesce(i.provider_id, i.identity_data->>'sub'), case i.provider when 'azure' then 'microsoft' else i.provider end,
           i.user_id, null, i.created_at, i.updated_at
    from auth.identities i join auth.users u on u.id = i.user_id
    where ${account("u")} and i.provider <> 'email' and coalesce(i.provider_id, i.identity_data->>'sub') is not null`],
  ["user_settings", `
    select p.id as user_id, coalesce(p.email_enabled, true) as email_enabled, coalesce(p.push_enabled, true) as push_enabled,
           p.sms_enabled, p.phone, p.notification_time, coalesce(p.created_at, now()) as created_at, coalesce(p.updated_at, now()) as updated_at
    from public.users p join auth.users u on u.id = p.id where ${account("u")}`],
  ["calendars", `
    select c.id, c.name, case s.stock_decrement_method when 'daily_midnight' then 'daily' else 'pillbox' end as stock_decrement,
           coalesce(c.created_at, now()) as created_at, coalesce(c.updated_at, now()) as updated_at
    from public.calendars c left join public.calendar_settings s on s.calendar_id = c.id where ${live}`],
  ["calendar_members", `
    select gen_random_uuid() as id, c.id as calendar_id, c.owner_uid as user_id, null as invited_email, 'owner' as role,
           coalesce(s.notifications_enabled, true) as notifications_enabled, null::uuid as invited_by, null as invitation_token,
           coalesce(c.created_at, now()) as accepted_at, coalesce(c.created_at, now()) as created_at, coalesce(c.updated_at, now()) as updated_at
    from public.calendars c left join public.calendar_settings s on s.calendar_id = c.id where ${live}
    union all
    select sc.id, c.id, sc.receiver_uid, null, case sc.access when 'read' then 'viewer' else 'editor' end,
           coalesce(ss.notifications_enabled, true), c.owner_uid,
           case when sc.accepted_at is not null then null when ${exposed("sc.created_at")} then ${fresh} else sc.token::text end,
           sc.accepted_at, coalesce(sc.created_at, now()), coalesce(sc.updated_at, now())
    from public.shared_calendars sc join public.calendars c on c.id = sc.calendar_id
    join auth.users r on r.id = sc.receiver_uid and ${account("r")}
    left join public.shared_calendar_settings ss on ss.shared_calendar_id = sc.id
    where ${live} and sc.deleted_at is null and sc.receiver_uid <> c.owner_uid
    union all
    select i.id, c.id, null, lower(i.invited_email), case i.role when 'read' then 'viewer' when 'admin' then 'admin' else 'editor' end,
           true, c.owner_uid, i.token::text, null, i.created_at, coalesce(i.updated_at, now())
    from public.invitations i join public.calendars c on c.id = i.calendar_id
    where ${live} and i.deleted_at is null and i.accepted_at is null and i.invited_email is not null
      and not ${exposed("i.created_at")}`],
  ["calendar_links", `
    select t.id, c.id as calendar_id, 'share' as kind, t.id::text as token, t.owner_uid as created_by, t.expires_at,
           null::timestamptz as last_accessed_at, null as last_user_agent, coalesce(t.created_at, now()) as created_at
    from public.shared_tokens t join public.calendars c on c.id = t.calendar_id
    where ${live} and t.deleted_at is null and (t.expires_at is null or t.expires_at > now()) and not ${exposed("t.created_at")}
      and ${stillHasAccess("t.owner_uid")}
    union all
    select t.id, c.id, 'ics', case when ${exposed("t.created_at")} then ${fresh} else t.token end, t.owner_uid, null,
           t.last_accessed_at, t.last_user_agent, coalesce(t.created_at, now())
    from public.ics_tokens t join public.calendars c on c.id = t.calendar_id
    where ${live} and t.deleted_at is null and ${stillHasAccess("t.owner_uid")}`],
  ["medicines", `
    select b.id, c.id as calendar_id, b.name, b.dose as dose_mg, greatest(b.box_capacity, 0) as box_capacity,
           greatest(b.stock_alert_threshold, 0) as stock_alert_threshold, b.code_fmd as fmd_code,
           coalesce(b.created_at, now()) as created_at, coalesce(b.updated_at, now()) as updated_at
    from public.medicine_boxes b join public.calendars c on c.id = b.calendar_id where ${live} and b.deleted_at is null`],
  ["medicine_schedules", `
    select m.id, b.id as medicine_id, m.time_of_day, greatest(m.interval_days, 1) as interval_days, m.tablet_count, m.start_date,
           m.max_date::date as end_date, coalesce(m.created_at, now()) as created_at, coalesce(m.updated_at, now()) as updated_at
    from public.medicine_box_conditions m join public.medicine_boxes b on b.id = m.box_id
    join public.calendars c on c.id = b.calendar_id
    where ${live} and b.deleted_at is null and m.deleted_at is null and m.tablet_count > 0
      and (m.max_date is null or m.start_date is null or m.max_date::date >= m.start_date)`],
  ["pillbox_fills", `
    select p.id, c.id as calendar_id, date_trunc('week', p.prepared_at)::date as week_start,
           (select o.id from auth.users o where o.id = p.prepared_by and o.deleted_at is null) as prepared_by, p.prepared_at, p.restored_at
    from public.pillbox_uses p join public.calendars c on c.id = p.calendar_id where ${live}`],
  // The old application kept no history: the stock of each medicine becomes its first movement.
  ["stock_movements", `
    select b.id as medicine_id, round(b.stock_quantity::numeric, 2) as delta, 'initial' as reason
    from public.medicine_boxes b join public.calendars c on c.id = b.calendar_id
    where ${live} and b.deleted_at is null and round(b.stock_quantity::numeric, 2) <> 0`],
  ["notifications", `
    select n.id, n.user_id,
           case n.type when 'low_stock' then 'low_stock' when 'calendar_invitation' then 'invitation_received'
             when 'calendar_invitation_accepted' then 'invitation_accepted' when 'calendar_invitation_rejected' then 'invitation_declined'
             when 'calendar_shared_deleted_by_receiver' then 'member_left' when 'calendar_shared_deleted_by_owner' then 'member_removed' end as type,
           (select c.id from public.calendars c where c.id = n.calendar_id and ${live}) as calendar_id,
           (select b.id from public.medicine_boxes b join public.calendars c on c.id = b.calendar_id
             where b.id = n.medication_id and b.deleted_at is null and ${live}) as medicine_id,
           (select a.id from auth.users a where a.id = n.sender_uid and ${account("a")}) as actor_id,
           coalesce(n.content, '{}'::jsonb) as data, case when n.read then coalesce(n.updated_at, now()) end as read_at,
           coalesce(n.created_at, n.timestamp, now()) as created_at
    from public.notifications n join auth.users u on u.id = n.user_id
    where ${account("u")} and n.type in ('low_stock', 'calendar_invitation', 'calendar_invitation_accepted',
      'calendar_invitation_rejected', 'calendar_shared_deleted_by_receiver', 'calendar_shared_deleted_by_owner')`],
  ["push_devices", `
    select t.token, t.uid as user_id, t.provider, t.platform, t.project_id, t.device_name,
           coalesce(t.created_at, now()) as created_at, coalesce(t.updated_at, now()) as updated_at
    from public.push_tokens t join auth.users u on u.id = t.uid where ${account("u")} and not ${exposed("t.created_at")}`],
  ["medicine_catalog", `
    select name, dose, forme_pharmaceutique as pharmaceutical_form, voie_administration as administration_route,
           conditionnement as packaging, substance_active as active_substance, code_atc as atc_code, code_cnk as cnk_code,
           code_fmd as fmd_code, url_notice_fr as leaflet_url_fr, url_notice_nl as leaflet_url_nl, url_notice_de as leaflet_url_de,
           url_rcp as spc_url, url_summary_rmp_fr as rmp_summary_url_fr, url_summary_rmp_nl as rmp_summary_url_nl,
           url_summary_rmp_de as rmp_summary_url_de, date_derniere_publication_rcp_notice as leaflet_published_on,
           date_derniere_approbation_rcp_notice as leaflet_approved_on
    from public.medicaments_afmps`],
];

/**
 * Copies a Supabase project (accounts and application data) into the new model.
 * The target must be empty of application data: run it once, in one transaction.
 * Returns the number of rows written per table.
 */
export async function migrateSupabase(source: Queryable, target: Queryable, exposedBefore: Date | null = null) {
  const written: Record<string, number> = {};
  for (const [table, query] of steps) {
    // PostgreSQL serialises the rows itself: going through JavaScript dates would shift
    // every `date` by the time zone of the machine running the migration.
    const result = await source.query(
      `select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) as rows from (${query}) t`,
      query.includes("$1") ? [exposedBefore] : [],
    );
    const rows: Record<string, unknown>[] = result.rows[0].rows;
    written[table] = 0;
    // Batches keep each statement well under the protocol limits for large tables.
    for (let i = 0; i < rows.length; i += 2000) {
      const batch = rows.slice(i, i + 2000);
      const columns = Object.keys(batch[0]).map((c) => `"${c}"`).join(", ");
      const result = await target.query(
        `insert into "${table}" (${columns}) select ${columns} from jsonb_populate_recordset(null::"${table}", $1::jsonb)
         on conflict do nothing`,
        [JSON.stringify(batch)],
      );
      written[table] += result.rowCount ?? 0;
    }
  }
  return written;
}

// SUPABASE_DB_URL: source (read only). DATABASE_URL: target, already migrated and empty.
// Optional argument: ISO date before which tokens are considered leaked.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const exposedBefore = process.argv[2] ? new Date(process.argv[2]) : null;
  if (exposedBefore && Number.isNaN(exposedBefore.getTime())) throw new Error("Usage: migrate-supabase.ts [ISO date]");
  const source = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  const target = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await source.connect();
  await target.connect();
  try {
    await target.query("begin");
    console.log(await migrateSupabase(source, target, exposedBefore));
    await target.query("commit");
  } catch (error) {
    await target.query("rollback");
    throw error;
  } finally {
    await source.end();
    await target.end();
  }
}
