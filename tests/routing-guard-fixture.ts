import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import routing from "../extensions/routing/session.ts";

export default function guardFixture(pi: ExtensionAPI) {
  const mode = process.env.ROUTING_GUARD_FIXTURE;
  routing(new Proxy(pi, {
    get(target, name) {
      if (name === "setModel" && mode === "switch") return async () => false;
      if (name === "setModel" && mode === "switch-later")
        return async (model: Parameters<ExtensionAPI["setModel"]>[0]) =>
          model.provider === "google" ? false : target.setModel(model);
      // Verify the post-compaction observer through Pi's real native summary
      // path in the network-disabled fixture only.
      if (name === "on" && mode === "observe-compaction") {
        return (event: string, handler: (data: any, ctx: any) => unknown) => {
          const on = target.on as (event: string, handler: (data: any, ctx: any) => unknown) => void;
          if (event !== "session_before_compact") return on(event, handler);
          return () => {};
        };
      }
      if (name === "on" && mode === "mismatch") {
        return (event: string, handler: (data: any, ctx: any) => unknown) => {
          const on = target.on as (event: string, handler: (data: any, ctx: any) => unknown) => void;
          on(event, (data, ctx) => {
            if (event === "before_provider_request") data.payload.model = "fixture-wrong-model";
            return handler(data, ctx);
          });
        };
      }
      return Reflect.get(target, name);
    },
  }));
}
