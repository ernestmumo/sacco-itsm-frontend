export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { configureNodeNetworkDefaults } = await import("@/lib/node-network");
    configureNodeNetworkDefaults();
  }
}
