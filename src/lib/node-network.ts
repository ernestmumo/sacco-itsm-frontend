import dns from "node:dns";
import net from "node:net";

const MIN_AUTO_SELECT_FAMILY_ATTEMPT_TIMEOUT_MS = 2000;

const globalForNodeNetwork = globalThis as unknown as {
  nodeNetworkDefaultsConfigured?: boolean;
};

/**
 * Mitigates Node.js v20/v22 Happy Eyeballs (RFC 8305) false ETIMEDOUT failures
 * on networks where DNS64 synthesizes unreachable 64:ff9b::/96 IPv6 records
 * alongside IPv4 endpoints with >250ms TCP RTT.
 */
export function configureNodeNetworkDefaults(): void {
  if (globalForNodeNetwork.nodeNetworkDefaultsConfigured) {
    return;
  }

  if (typeof dns.setDefaultResultOrder === "function") {
    dns.setDefaultResultOrder("ipv4first");
  }

  if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === "function") {
    const current =
      typeof net.getDefaultAutoSelectFamilyAttemptTimeout === "function"
        ? net.getDefaultAutoSelectFamilyAttemptTimeout()
        : 250;

    if (current < MIN_AUTO_SELECT_FAMILY_ATTEMPT_TIMEOUT_MS) {
      net.setDefaultAutoSelectFamilyAttemptTimeout(
        MIN_AUTO_SELECT_FAMILY_ATTEMPT_TIMEOUT_MS
      );
    }
  }

  globalForNodeNetwork.nodeNetworkDefaultsConfigured = true;
}
