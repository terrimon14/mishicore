// Local stand-ins for Cloudflare Siteverify and an SMTP server (implicit TLS), for the contact tests.
// They listen on 127.0.0.1 only and never forward anything: no real email is sent.
import http from "node:http";
import tls from "node:tls";

/**
 * Siteverify mock. The token's prefix decides the answer:
 *   ok-…      success for hostname "localhost", action "contact", issued now
 *   host-…    success, but issued on another hostname
 *   action-…  success, but for another action
 *   old-…     success, but issued 10 minutes ago
 *   expired-… "timeout-or-duplicate"
 *   invalid-… "invalid-input-response"
 *   down-…    HTTP 500
 *   slow-…    answers after 9 s (past the app's 6 s timeout)
 * A token seen twice gets "timeout-or-duplicate", as Cloudflare does (except Cloudflare's shared test token).
 */
export function startTurnstileMock({ port, secret }) {
  const seen = new Set();
  const calls = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", async () => {
      const form = new URLSearchParams(body);
      const token = form.get("response") ?? "";
      calls.push({ token, remoteip: form.get("remoteip"), secret: form.get("secret") === secret });
      const send = (status, data) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(data)); };
      if (form.get("secret") !== secret) return send(200, { success: false, "error-codes": ["invalid-input-secret"] });
      if (token.startsWith("down-")) return send(500, { success: false });
      if (token.startsWith("slow-")) await new Promise(resolve => setTimeout(resolve, 9_000));
      // Cloudflare's test keys hand out one shared dummy token that always verifies.
      if (token !== "XXXX.DUMMY.TOKEN.XXXX" && (seen.has(token) || token.startsWith("expired-"))) return send(200, { success: false, "error-codes": ["timeout-or-duplicate"] });
      seen.add(token);
      if (token.startsWith("invalid-")) return send(200, { success: false, "error-codes": ["invalid-input-response"] });
      const now = Date.now();
      send(200, {
        success: true,
        hostname: token.startsWith("host-") ? "evil.example" : "localhost",
        action: token.startsWith("action-") ? "login" : "contact",
        challenge_ts: new Date(token.startsWith("old-") ? now - 10 * 60_000 : now).toISOString(),
        "error-codes": [],
      });
    });
  });
  return new Promise(resolve => server.listen(port, "127.0.0.1", () => resolve({ server, calls })));
}

/**
 * SMTP mock over implicit TLS. `control.mode` can change between requests:
 *   ok             accepts every message
 *   slow           waits 1.5 s before accepting the message
 *   reject         answers 550 to the message (definite rejection)
 *   auth           answers 535 to the login
 *   stall-greeting never sends its greeting (the app's greeting timeout fires)
 *   stall-data     receives the message and never answers (the socket goes silent)
 */
export function startSmtpMock({ port, key, cert }) {
  const control = { mode: "ok", messages: [] };
  const server = tls.createServer({ key, cert }, socket => {
    socket.on("error", () => {});
    const mode = control.mode;
    if (mode === "stall-greeting") return;
    let buffer = "", inData = false, mail = "";
    const say = line => socket.write(line + "\r\n");
    say("220 mock.smtp ESMTP");
    socket.on("data", chunk => {
      buffer += chunk.toString("utf8");
      let index;
      while ((index = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (inData) {
          if (line !== ".") { mail += (line.startsWith("..") ? line.slice(1) : line) + "\r\n"; continue; }
          inData = false;
          if (mode === "stall-data") continue;
          if (mode === "reject") { say("550 5.7.1 Message rejected"); continue; }
          const accept = () => { control.messages.push(mail); mail = ""; say("250 2.0.0 OK queued"); };
          if (mode === "slow") setTimeout(accept, 1_500); else accept();
          continue;
        }
        const command = line.slice(0, 4).toUpperCase();
        if (command === "EHLO" || command === "HELO") socket.write("250-mock.smtp\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n");
        else if (command === "AUTH") say(mode === "auth" ? "535 5.7.8 Authentication failed" : "235 2.7.0 Authentication successful");
        else if (command === "MAIL" || command === "RCPT") say("250 2.1.0 OK");
        else if (command === "DATA") { inData = true; say("354 End data with <CR><LF>.<CR><LF>"); }
        else if (command === "QUIT") { say("221 Bye"); socket.end(); }
        else say("250 OK");
      }
    });
  });
  return new Promise(resolve => server.listen(port, "127.0.0.1", () => resolve({ server, control })));
}
