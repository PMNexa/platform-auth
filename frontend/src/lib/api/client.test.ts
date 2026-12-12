import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const UNAVAILABLE = /server is restarting/;

const answers: number[] = [];
const calls: number[] = [];

// The client module builds its axios instance on import, copying the defaults
// then - so the adapter is installed before the import below.
axios.defaults.adapter = async (config) => {
  const status = answers[Math.min(calls.length, answers.length - 1)];
  calls.push(status);
  const response = { status, statusText: "", headers: {}, config, data: status >= 400 ? "<html></html>" : { ok: true } };
  if (status >= 400) throw new axios.AxiosError("failed", "ERR_BAD_RESPONSE", config, undefined, response as never);
  return response as never;
};
const { ApiError, apiRequest } = await import("./client");

function stub(statuses: number[]) {
  answers.splice(0, answers.length, ...statuses);
  calls.splice(0);
  return { calls };
}

describe("apiRequest 503 retry", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends a POST again after 503 and resolves", async () => {
    const { calls } = stub([503, 503, 200]);
    const result = apiRequest("/api/v1/auth/login", { method: "POST", data: {} });
    await vi.runAllTimersAsync();
    await expect(result).resolves.toEqual({ ok: true });
    expect(calls).toHaveLength(3);
  });

  it("shows the restart message when 503 outlasts the retries", async () => {
    stub([503]);
    const result = apiRequest("/x", { method: "POST" }).then(() => undefined, (e: unknown) => e as InstanceType<typeof ApiError>);
    await vi.runAllTimersAsync();
    const error = (await result)!;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(503);
    expect(error.message).toMatch(UNAVAILABLE);
  });

  it("does not resend a POST after 502", async () => {
    const { calls } = stub([502]);
    const result = apiRequest("/x", { method: "POST" }).then(() => undefined, (e: unknown) => e as InstanceType<typeof ApiError>);
    await vi.runAllTimersAsync();
    expect((await result)?.status).toBe(502);
    expect(calls).toHaveLength(1);
  });

  it("resends a GET after 502", async () => {
    const { calls } = stub([502, 200]);
    const result = apiRequest("/x");
    await vi.runAllTimersAsync();
    await expect(result).resolves.toEqual({ ok: true });
    expect(calls).toHaveLength(2);
  });

  it("still redirects on 401 without retrying", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    const { calls } = stub([401]);
    await expect(apiRequest("/x")).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(1);
    expect(assign).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
