import { runPipeline } from "../remote-agent/src/pipeline";
const result = await runPipeline({});
console.log(JSON.stringify(result, null, 2));
