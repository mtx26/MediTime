# MediTime client

Everything the web and mobile applications share that is not interface: the typed API
client, the cache and authentication. Types come from the Hono application in
`apps/api`; there is no API description to maintain by hand.

```ts
// web
export const { auth, queries, mutations, queryClient } = createWebClient({ baseUrl });

// mobile: the application installs expo-secure-store, expo-network, expo-linking,
// expo-constants, expo-crypto and expo-web-browser
export const { auth, queries, mutations, queryClient } =
  createExpoClient({ baseUrl, scheme: "meditime", storage, crypto, openBrowser });
```

Wrap the application in `<QueryClientProvider client={queryClient}>`, then:

```tsx
const { data } = useQuery(queries.medicines(calendarId));
const refill = useMutation(mutations.changeStock(calendarId));
```

`hooks` holds what several screens work out from these queries: medicines to buy again, week
whose pillbox is still to prepare. `createFormat(t, language)` writes dates and quantities.

## Cache

There is no realtime channel. Data stays fresh this way:

- a mutation refreshes everything that depends on what it changed, and stays pending
  until the new data is there. Keys form a tree (`src/queries.ts`): invalidating a
  calendar covers its medicines, schedule, stock, pillbox, members and links;
- coming back to the application, or back online, refetches what is on screen;
- between two screens, data younger than 30 seconds is reused.

The application must report the signed-in account to `clearCacheOnAccountChange`, so
that one person's data is never shown to the next.

## Skeletons

`@meditime/client/samples` answers every query of a page with filler, and sends nothing. While
its data is on the way, a page draws itself with these samples, greyed (`Skeleton`, in both
applications): the skeleton always has the layout of the page, on a phone and on a tablet. A
page that waits for a new query needs a sample for it.

## Days

`src/days.ts` handles calendar days as `YYYY-MM-DD` strings (week, intakes due, last day a
stock covers), so that no time zone can shift them. `today()` is the day of the device.

## Intakes

`src/intakes.ts` puts the schedules of a medicine into one short sentence (`1 then ½,
alternating`), for both applications. Conditions are added up day by day before being put
into words, so that two different treatments never read the same; a treatment with no exact
short wording says today's dose and that it varies. The application gives its translations
(`intakes.*` in `packages/i18n`) and formats. The tests check this on random treatments in
every language: run them after changing one of these texts.

## Medicines

`src/medicine.ts` reads what is typed about a medicine (dose, stock, intakes line by line or
through questions in everyday words) and turns it into what the API expects. Both
applications use it, so that the same answers always give the same intakes.

## Errors

`errorCode(error)` gives a stable code to translate: the API's own, `invalid_request`,
`internal_error` or `network_error`. Refusals (4xx) are not retried.

## Tests

`npm test` runs against the real API code and wipes its database: same `DATABASE_URL`
rules as [`apps/api`](../../apps/api/README.md).
