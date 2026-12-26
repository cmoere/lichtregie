// Real size of every model in metres [width, height, depth]. Kept as a table, so that the lists open without building all bodies.
import {writeFileSync} from "node:fs";
import {models, solid} from "../public/desk-models.mjs";
const rows = Object.keys(models).map(key => `  ${key}: [${solid(key).size.map(value => Math.round(value * 1000) / 1000).join(", ")}]`);
writeFileSync(new URL("../public/desk-model-sizes.mjs", import.meta.url), `// Made by scripts/build-model-sizes.mjs: width, height and depth of the models in metres.\nexport const modelSizes = Object.freeze({\n${rows.join(",\n")}\n});\n`);
