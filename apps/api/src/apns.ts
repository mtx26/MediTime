import { createPrivateKey, sign } from "node:crypto";
import { connect } from "node:http2";

/** What a phone shows when it is time to take something: the `IntakesNow` Live Activity of the application. */
export type Intakes = {
  id: string; title: string; calendar: string; time: string; count: string;
  lines: { name: string; quantity: string }[];
};
/** Starts it on these phones and returns the tokens that no longer exist. */
export type StartActivity = (tokens: string[], intakes: Intakes) => Promise<string[]>;
export type ApnsConfig = { host: string; keyId: string; teamId: string; bundleId: string; privateKey: string };

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * Apple's own push service. Expo's, which carries the notifications, cannot start a Live
 * Activity, and an application that is closed cannot either.
 */
export function apns({ host, keyId, teamId, bundleId, privateKey }: ApnsConfig): StartActivity {
  const key = createPrivateKey(privateKey);
  let signed = { at: 0, token: "" };
  /** Apple refuses a token older than an hour, and one renewed more than every twenty minutes. */
  const bearer = () => {
    const at = Math.floor(Date.now() / 1000);
    if (at - signed.at > 40 * 60) {
      const content = `${encode({ alg: "ES256", kid: keyId })}.${encode({ iss: teamId, iat: at })}`;
      signed = { at, token: `${content}.${sign("sha256", Buffer.from(content), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}` };
    }
    return signed.token;
  };

  return async (tokens, intakes) => {
    const at = Math.floor(Date.now() / 1000), body = intakes.lines.map(({ name, quantity }) => `${name} ${quantity}`).join(", ");
    const payload = JSON.stringify({ aps: {
      timestamp: at, event: "start", "attributes-type": "LiveActivityAttributes", attributes: {},
      // The name given to `createLiveActivity`, and what `expo-widgets` hands to its layout.
      "content-state": { name: "IntakesNow", props: JSON.stringify(intakes) },
      alert: { title: `${intakes.title}, ${intakes.calendar}`, body, sound: "default" },
    } });
    const session = connect(host);
    // Without a listener, a connection that fails would stop the whole process.
    const broken = new Promise<never>((_, reject) => { session.once("error", reject); });
    broken.catch(() => undefined);
    const send = (token: string) => new Promise<{ status: number; reason: string }>((resolve, reject) => {
      const request = session.request({
        ":method": "POST", ":path": `/3/device/${token}`, authorization: `bearer ${bearer()}`,
        "apns-push-type": "liveactivity", "apns-topic": `${bundleId}.push-type.liveactivity`, "apns-priority": "10",
        // Told late, it would be told wrong: Apple drops it when the phone stays off.
        "apns-expiration": String(at + 30 * 60),
      });
      let status = 0, answer = "";
      request.setEncoding("utf8").setTimeout(15_000, () => request.destroy(new Error("APNs did not answer")));
      request.on("response", (headers) => { status = Number(headers[":status"]); });
      request.on("data", (chunk: string) => { answer += chunk; });
      request.on("error", reject);
      request.on("end", () => resolve({ status, reason: /"reason":"(\w+)"/.exec(answer)?.[1] ?? "" }));
      request.end(payload);
    });
    try {
      const answers = await Promise.race([Promise.all(tokens.map(send)), broken]);
      const gone = tokens.filter((_, index) => answers[index].status === 410 || answers[index].reason === "BadDeviceToken");
      const refused = answers.find(({ status, reason }) => status !== 200 && status !== 410 && reason !== "BadDeviceToken");
      if (refused) throw new Error(`APNs answered ${refused.status} ${refused.reason}`);
      return gone;
    } finally { session.close(); }
  };
}
