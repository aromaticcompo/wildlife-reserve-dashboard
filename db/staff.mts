import { newSecret, otpauthUrl } from "../lib/totp";
import { connect } from "./connect";

async function main() {
  const [command, rawName, ...extra] = process.argv.slice(2);
  const name = rawName?.trim() ?? "";
  if (extra.length || !["add", "remove", "list"].includes(command) ||
      (command === "list" && rawName !== undefined)) {
    throw new Error('Usage: npm run staff -- add "Name" | remove "Name" | list');
  }
  if (command !== "list" && (!name || [...name].length > 60)) {
    throw new Error("Name must be between 1 and 60 characters.");
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = connect(url, { max: 1 });
  try {
    if (command === "list") {
      const rows = await db`select name, created_at from staff order by lower(name)`;
      for (const row of rows) console.log(row.name, row.created_at.toISOString());
    } else if (command === "remove") {
      const [row] = await db`delete from staff where lower(name) = lower(${name}) returning name`;
      if (!row) throw new Error("Staff member not found.");
      console.log("Removed", row.name);
    } else {
      const secret = newSecret();
      await db.begin(async (tx) => {
        // Serialize additions so concurrent commands cannot exceed the limit.
        await tx`lock table staff in share row exclusive mode`;
        const [row] = await tx`select count(*)::int as total from staff`;
        if (row.total >= 5) throw new Error("There are already 5 staff.");
        const added = await tx`insert into staff (name, totp_secret) values (${name}, ${secret})
          on conflict do nothing returning id`;
        if (!added.length) throw new Error("That name is already used.");
      });
      console.log(name);
      console.log(secret.match(/.{4}/g)?.join(" "));
      console.log(otpauthUrl(name, secret));
      console.log("Add this key in the staff member's authenticator app, then delete this output.");
    }
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
