/**
 * OpenAPI 3.1 description of the public read API. Served at /openapi.json and rendered at /docs.
 * Keep in sync with server.ts and HANDSHAKE.md.
 */

const attribution = {
  type: "object",
  required: ["text", "url"],
  properties: {
    text: { type: "string", example: "Price data by CoinGecko" },
    url: { type: "string", format: "uri", example: "https://www.coingecko.com/en/api" },
  },
} as const;

const receipt = {
  type: ["object", "null"],
  required: ["signature", "url"],
  properties: {
    signature: { type: "string", description: "Solana transaction signature of the memo" },
    url: { type: "string", format: "uri", description: "Solana Explorer link" },
  },
} as const;

const notFound = {
  description: "Not found",
  content: { "application/json": { schema: { type: "object", properties: { error: { type: "string", example: "not_found" } } } } },
} as const;

export function openApiSpec(serverUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Callboard API",
      version: "1.0.0",
      description: [
        "Read-only API for Callboard, an AI agent that records crypto price calls on Solana and grades them with CoinGecko prices.",
        "",
        "Every call listed here has an onchain receipt: a memo transaction from the agent wallet (see `/v1/meta`). Open `receipts.call.url` on any call to check it on Solana Explorer. Resolved calls also carry `receipts.result`, a second memo that references the first.",
        "",
        "All prices are in USD and come from the CoinGecko API. Price data by CoinGecko: https://www.coingecko.com/en/api",
      ].join("\n"),
    },
    servers: [{ url: serverUrl }],
    tags: [
      { name: "Agent", description: "Agent wallet, grading method and health" },
      { name: "Calls", description: "Recorded calls and their proof data" },
      { name: "Callers", description: "Caller records and the leaderboard" },
    ],
    paths: {
      "/health": {
        get: {
          tags: ["Agent"],
          summary: "Health check",
          responses: {
            "200": {
              description: "Service is up",
              content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean" }, time: { type: "string", format: "date-time" } } } } },
            },
          },
        },
      },
      "/v1/meta": {
        get: {
          tags: ["Agent"],
          summary: "Agent wallet, Solana cluster and grading method",
          description: "Use the agent wallet address to see every receipt the agent has written.",
          responses: { "200": { description: "Agent metadata", content: { "application/json": { schema: { $ref: "#/components/schemas/Meta" } } } } },
        },
      },
      "/v1/calls": {
        get: {
          tags: ["Calls"],
          summary: "Recent calls, newest first",
          parameters: [
            { name: "status", in: "query", required: false, schema: { type: "string", enum: ["open", "hit", "miss"] }, description: "Filter by state" },
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
          ],
          responses: {
            "200": {
              description: "Calls",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["calls", "attribution"],
                    properties: { calls: { type: "array", items: { $ref: "#/components/schemas/Call" } }, attribution: { $ref: "#/components/schemas/Attribution" } },
                  },
                },
              },
            },
          },
        },
      },
      "/v1/calls/{id}": {
        get: {
          tags: ["Calls"],
          summary: "One call with its price history (proof page data)",
          description:
            "`series` covers 30 minutes before the call to 30 minutes after the result (or to now while open). Points for Solana pool tokens include candle `high` and `low`; listed coins have `price` only. `series` can be empty when CoinGecko has no history for the window.",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: {
            "200": {
              description: "Call and price series",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["call", "series", "attribution"],
                    properties: {
                      call: { $ref: "#/components/schemas/Call" },
                      series: { type: "array", items: { $ref: "#/components/schemas/PricePoint" } },
                      attribution: { $ref: "#/components/schemas/Attribution" },
                    },
                  },
                },
              },
            },
            "404": notFound,
          },
        },
      },
      "/v1/leaderboard": {
        get: {
          tags: ["Callers"],
          summary: "Callers ranked by hit rate",
          parameters: [
            { name: "min", in: "query", required: false, schema: { type: "integer", minimum: 0 }, description: "Minimum resolved calls to appear (defaults to the server setting)" },
          ],
          responses: {
            "200": {
              description: "Leaderboard",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["minResolved", "callers", "attribution"],
                    properties: {
                      minResolved: { type: "integer" },
                      callers: {
                        type: "array",
                        items: { allOf: [{ type: "object", properties: { rank: { type: "integer" } } }, { $ref: "#/components/schemas/CallerStats" }] },
                      },
                      attribution: { $ref: "#/components/schemas/Attribution" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/v1/callers/{username}": {
        get: {
          tags: ["Callers"],
          summary: "A caller's record and calls",
          parameters: [{ name: "username", in: "path", required: true, schema: { type: "string" }, description: "Telegram username, without @" }],
          responses: {
            "200": {
              description: "Caller stats and up to 100 calls",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["caller", "calls", "attribution"],
                    properties: {
                      caller: { $ref: "#/components/schemas/CallerStats" },
                      calls: { type: "array", items: { $ref: "#/components/schemas/Call" } },
                      attribution: { $ref: "#/components/schemas/Attribution" },
                    },
                  },
                },
              },
            },
            "404": notFound,
          },
        },
      },
    },
    components: {
      schemas: {
        Attribution: attribution,
        Receipt: receipt,
        Token: {
          type: "object",
          required: ["kind", "ref", "symbol", "name", "poolAddress"],
          properties: {
            kind: { type: "string", enum: ["coin", "onchain"], description: "Listed CoinGecko coin, or a Solana token found through onchain pools" },
            ref: { type: "string", description: "CoinGecko coin id, or Solana mint address", example: "bonk" },
            symbol: { type: "string", example: "BONK" },
            name: { type: "string", example: "Bonk" },
            poolAddress: { type: ["string", "null"], description: "Main Solana pool (onchain tokens only)" },
          },
        },
        Call: {
          type: "object",
          required: ["id", "token", "direction", "targetPrice", "priceAtCall", "priceSourceAt", "neededMovePct", "calledAt", "deadline", "status", "receipts"],
          properties: {
            id: { type: "string", format: "uuid" },
            caller: {
              type: "object",
              properties: { username: { type: ["string", "null"] }, displayName: { type: "string" } },
            },
            token: { $ref: "#/components/schemas/Token" },
            direction: { type: "string", enum: ["above", "below"] },
            targetPrice: { type: "number", description: "USD", example: 0.00005 },
            priceAtCall: { type: "number", description: "USD, from CoinGecko when the call was made", example: 0.0000243 },
            priceSourceAt: { type: "string", format: "date-time", description: "When priceAtCall was fetched" },
            neededMovePct: { type: "number", example: 105.8 },
            calledAt: { type: "string", format: "date-time" },
            deadline: { type: "string", format: "date-time" },
            status: { type: "string", enum: ["open", "hit", "miss"] },
            resolvedAt: { type: ["string", "null"], format: "date-time" },
            resolvePrice: { type: ["number", "null"], description: "Price that decided the result" },
            resolveMethod: {
              type: ["string", "null"],
              enum: ["live_price", "ohlcv_confirmation", "deadline", null],
              description:
                "live_price: a live price crossed the target before the deadline. ohlcv_confirmation: price history showed a touch before the deadline. deadline: no touch by the deadline.",
            },
            lastPrice: { type: ["number", "null"], description: "Latest price seen by the grader" },
            lastCheckedAt: { type: ["string", "null"], format: "date-time" },
            rawText: { type: "string", description: "What the caller wrote", example: "BONK to $0.00005 by Friday" },
            receipts: {
              type: "object",
              properties: { call: { $ref: "#/components/schemas/Receipt" }, result: { $ref: "#/components/schemas/Receipt" } },
            },
          },
        },
        CallerStats: {
          type: "object",
          required: ["displayName", "total", "open", "hits", "misses"],
          properties: {
            username: { type: ["string", "null"] },
            displayName: { type: "string" },
            total: { type: "integer" },
            open: { type: "integer" },
            hits: { type: "integer" },
            misses: { type: "integer" },
            hitRate: { type: ["number", "null"], minimum: 0, maximum: 1, description: "Hits over resolved calls" },
            avgMovePct: { type: ["number", "null"], description: "Average size of the move called, in percent" },
          },
        },
        PricePoint: {
          type: "object",
          required: ["t", "price"],
          properties: {
            t: { type: "integer", description: "Unix time in milliseconds" },
            price: { type: "number" },
            high: { type: "number" },
            low: { type: "number" },
          },
        },
        Meta: {
          type: "object",
          properties: {
            cluster: { type: "string", example: "devnet" },
            agentWallet: { type: "object", properties: { address: { type: "string" }, url: { type: "string", format: "uri" } } },
            grading: { type: "object", properties: { intervalSeconds: { type: "integer" }, method: { type: "string" } } },
            leaderboardMinResolved: { type: "integer" },
            attribution: { $ref: "#/components/schemas/Attribution" },
          },
        },
      },
    },
  };
}

/** Swagger UI page, loaded from jsDelivr so nothing extra ships with the backend. */
export function swaggerHtml(specUrl: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Callboard API</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css" />
  <style>body{margin:0} .topbar{display:none}</style>
</head>
<body>
  <div id="ui"></div>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js" crossorigin></script>
  <script>
    window.ui = SwaggerUIBundle({ url: ${JSON.stringify(specUrl)}, dom_id: "#ui", tryItOutEnabled: true, docExpansion: "list", defaultModelsExpandDepth: 0 });
  </script>
</body>
</html>`;
}
