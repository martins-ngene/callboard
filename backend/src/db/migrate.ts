import { db, migrate } from "./client.js";

await migrate();
console.log("Schema applied.");
await db().end();
