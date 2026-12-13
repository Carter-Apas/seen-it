import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

export const startDemo = (port = 4173) => {
  const server = createServer(async (request, response) => {
    const script =
      new URL(request.url, "http://localhost").pathname === "/demo.js";
    try {
      const body = await readFile(
        new URL(script ? "./demo.js" : "./index.html", import.meta.url),
      );
      response.writeHead(200, {
        "Content-Type": script ? "text/javascript" : "text/html",
      });
      response.end(body);
    } catch {
      response.writeHead(500);
      response.end("Demo unavailable");
    }
  });
  return new Promise((resolve) =>
    server.listen(port, "127.0.0.1", () => resolve(server)),
  );
};

if (process.argv[1]?.endsWith("demo/server.js")) {
  await startDemo();
  console.log("Demo ready at http://127.0.0.1:4173");
}
