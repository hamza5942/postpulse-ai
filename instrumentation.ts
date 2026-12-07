declare global {
  var __postpulseSchedulerStarted: boolean | undefined;
}

export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    globalThis.__postpulseSchedulerStarted
  ) {
    return;
  }

  globalThis.__postpulseSchedulerStarted = true;
  const { publishDueScheduledPosts } = await import("./lib/schedulerWorker");
  const tick = () => {
    void publishDueScheduledPosts().catch((error: unknown) => {
      console.error("Background scheduled publisher failed:", error);
    });
  };

  tick();
  setInterval(tick, 30_000);
}
