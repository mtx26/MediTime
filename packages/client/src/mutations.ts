import { mutationOptions, type QueryClient, type QueryKey } from "@tanstack/react-query";
import type { InferRequestType } from "hono/client";
import { parseResponse } from "hono/client";
import type { Api } from "./api";
import { keys } from "./queries";

type Calendar = Api["calendars"][":calendarId"];
type Medicine = Calendar["medicines"][":medicineId"];
type Json<T> = InferRequestType<T> extends { json: infer J } ? J : never;

/** Awaited by the mutations: they stay pending until the screen shows the new data. */
const refresh = (client: QueryClient, ...queryKeys: QueryKey[]) =>
  Promise.all(queryKeys.map((queryKey) => client.invalidateQueries({ queryKey })));

/**
 * Write side of the API: pass these to `useMutation`. Each one refreshes what it changed.
 * There is no realtime channel, so a mutation added here must do the same.
 */
export const createMutations = (api: Api) => {
  const calendar = api.calendars[":calendarId"];
  const medicine = calendar.medicines[":medicineId"];

  /** A change inside one calendar: everything computed from it is refreshed. */
  const inCalendar = <V, R>(calendarId: string, mutationFn: (variables: V) => Promise<R>) => mutationOptions({
    mutationFn,
    onSuccess: (_data, _variables, _result, { client }) => refresh(client, keys.calendar(calendarId)),
  });
  /** The calendar is gone for this user: refetching its details would only answer 404. */
  const leavingCalendar = <R, V = void>(calendarId: string, mutationFn: (variables: V) => Promise<R>) => mutationOptions({
    mutationFn,
    onSuccess: async (_data, _variables, _result, { client }) => {
      await refresh(client, keys.calendarLists);
      // Once the caller has left the calendar's screen: emptied before, that screen would show
      // its loading state, unmount what called this, and the way out would be lost.
      setTimeout(() => client.removeQueries({ queryKey: keys.calendar(calendarId) }));
    },
  });
  const refreshing = <R, V = void>(queryKeys: QueryKey[], mutationFn: (variables: V) => Promise<R>) => mutationOptions({
    mutationFn,
    onSuccess: (_data, _variables, _result, { client }) => refresh(client, ...queryKeys),
  });

  return {
    createCalendar: () => refreshing([keys.calendarLists], (json: Json<Api["calendars"]["$post"]>) =>
      parseResponse(api.calendars.$post({ json }))),
    updateCalendar: (calendarId: string) => refreshing([keys.calendarLists, keys.calendar(calendarId)], (json: Json<Calendar["$patch"]>) =>
      parseResponse(calendar.$patch({ param: { calendarId }, json }))),
    deleteCalendar: (calendarId: string) => leavingCalendar(calendarId, () =>
      parseResponse(calendar.$delete({ param: { calendarId } }))),
    restoreCalendar: () => mutationOptions({
      mutationFn: (calendarId: string) => parseResponse(calendar.restore.$post({ param: { calendarId } })),
      onSuccess: (_data, calendarId, _result, { client }) => refresh(client, keys.calendarLists, keys.calendar(calendarId)),
    }),

    createMedicine: (calendarId: string) => inCalendar(calendarId, (json: Json<Calendar["medicines"]["$post"]>) =>
      parseResponse(calendar.medicines.$post({ param: { calendarId }, json }))),
    updateMedicine: (calendarId: string) => inCalendar(calendarId, ({ medicineId, ...json }: { medicineId: string } & Json<Medicine["$patch"]>) =>
      parseResponse(medicine.$patch({ param: { calendarId, medicineId }, json }))),
    /** Several medicines at once, all or none: what a prescription changes. */
    changeMedicines: (calendarId: string) => inCalendar(calendarId, (json: Json<Calendar["medicines"]["changes"]["$post"]>) =>
      parseResponse(calendar.medicines.changes.$post({ param: { calendarId }, json }))),
    deleteMedicine: (calendarId: string) => inCalendar(calendarId, (medicineId: string) =>
      parseResponse(medicine.$delete({ param: { calendarId, medicineId } }))),
    restoreMedicine: (calendarId: string) => inCalendar(calendarId, (medicineId: string) =>
      parseResponse(medicine.restore.$post({ param: { calendarId, medicineId } }))),
    changeStock: (calendarId: string) => inCalendar(calendarId, ({ medicineId, ...json }: { medicineId: string } & Json<Medicine["stock"]["$post"]>) =>
      parseResponse(medicine.stock.$post({ param: { calendarId, medicineId }, json }))),

    fillPillbox: (calendarId: string) => inCalendar(calendarId, (week: string) =>
      parseResponse(calendar.pillbox.$post({ param: { calendarId }, json: { week } }))),
    restorePillbox: (calendarId: string) => inCalendar(calendarId, (fillId: string) =>
      parseResponse(calendar.pillbox[":fillId"].restore.$post({ param: { calendarId, fillId } }))),
    /** Puts the tablets of intakes that were not taken back into the stock; those already reported count once. */
    recordMissedIntakes: (calendarId: string) => inCalendar(calendarId, (json: Json<Calendar["missed-intakes"]["$post"]>) =>
      parseResponse(calendar["missed-intakes"].$post({ param: { calendarId }, json }))),
    /** Undoes `recordMissedIntakes`. */
    unrecordMissedIntakes: (calendarId: string) => inCalendar(calendarId, (json: Json<Calendar["missed-intakes"]["$delete"]>) =>
      parseResponse(calendar["missed-intakes"].$delete({ param: { calendarId }, json }))),

    inviteMember: (calendarId: string) => inCalendar(calendarId, (json: Json<Calendar["members"]["$post"]>) =>
      parseResponse(calendar.members.$post({ param: { calendarId }, json }))),
    updateMember: (calendarId: string) => inCalendar(calendarId, ({ memberId, ...json }: { memberId: string } & Json<Calendar["members"][":memberId"]["$patch"]>) =>
      parseResponse(calendar.members[":memberId"].$patch({ param: { calendarId, memberId }, json }))),
    removeMember: (calendarId: string) => inCalendar(calendarId, (memberId: string) =>
      parseResponse(calendar.members[":memberId"].$delete({ param: { calendarId, memberId } }))),
    /** `memberId` is the signed-in user's own membership. */
    leaveCalendar: (calendarId: string) => leavingCalendar(calendarId, (memberId: string) =>
      parseResponse(calendar.members[":memberId"].$delete({ param: { calendarId, memberId } }))),
    createLink: (calendarId: string) => inCalendar(calendarId, (json: Json<Calendar["links"]["$post"]>) =>
      parseResponse(calendar.links.$post({ param: { calendarId }, json }))),
    updateLink: (calendarId: string) => inCalendar(calendarId, ({ linkId, ...json }: { linkId: string } & Json<Calendar["links"][":linkId"]["$patch"]>) =>
      parseResponse(calendar.links[":linkId"].$patch({ param: { calendarId, linkId }, json }))),
    deleteLink: (calendarId: string) => inCalendar(calendarId, (linkId: string) =>
      parseResponse(calendar.links[":linkId"].$delete({ param: { calendarId, linkId } }))),

    acceptInvitation: () => refreshing([keys.invitations, keys.calendarLists], (memberId: string) =>
      parseResponse(api.invitations[":memberId"].accept.$post({ param: { memberId } }))),
    declineInvitation: () => refreshing([keys.invitations], (memberId: string) =>
      parseResponse(api.invitations[":memberId"].decline.$post({ param: { memberId } }))),

    readNotification: () => refreshing([keys.notifications], (notificationId: string) =>
      parseResponse(api.notifications[":notificationId"].read.$post({ param: { notificationId } }))),
    readAllNotifications: () => refreshing([keys.notifications], () =>
      parseResponse(api.notifications.read.$post())),
    deleteNotification: () => refreshing([keys.notifications], (notificationId: string) =>
      parseResponse(api.notifications[":notificationId"].$delete({ param: { notificationId } }))),

    updateSettings: () => refreshing([keys.settings], (json: Json<Api["me"]["settings"]["$patch"]>) =>
      parseResponse(api.me.settings.$patch({ json }))),
    registerDevice: () => mutationOptions({
      mutationFn: (json: Json<Api["me"]["devices"]["$put"]>) => parseResponse(api.me.devices.$put({ json })),
    }),
    /** To call before signing out: the device must stop receiving this account's reminders. */
    unregisterDevice: () => mutationOptions({
      mutationFn: (token: string) => parseResponse(api.me.devices.$delete({ json: { token } })),
    }),
    /** `data` is the image in base64. The picture lives in the session: refetch it afterwards. */
    setPhoto: () => mutationOptions({
      mutationFn: (data: string) => parseResponse(api.me.photo.$put({ json: { data } })),
    }),
    deletePhoto: () => mutationOptions({
      mutationFn: () => parseResponse(api.me.photo.$delete()),
    }),
    /** Reads a prescription and proposes medicines; nothing is saved. */
    analyzePrescription: () => mutationOptions({
      mutationFn: (json: Json<Api["documents"]["analyze"]["$post"]>) => parseResponse(api.documents.analyze.$post({ json })),
    }),
  };
};
