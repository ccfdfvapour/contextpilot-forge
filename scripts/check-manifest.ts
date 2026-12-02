import { validate } from "@forge/manifest";
import { fileURLToPath } from "node:url";

const original = process.cwd();
process.chdir(fileURLToPath(new URL("../forge-app", import.meta.url)));
try {
  const result = await validate();
  const errors = result.errors ?? [];
  if (errors.length) {
    console.error(JSON.stringify(errors, null, 2));
    process.exitCode = 1;
  } else
    console.log(
      "Forge manifest: official schema and module validation passed.",
    );
} finally {
  process.chdir(original);
}
