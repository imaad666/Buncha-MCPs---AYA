import fs from "node:fs";
import path from "node:path";
const guessConfigDir = () => {
    const fromEnv = process.env.CONFIG_DIR;
    if (fromEnv && fs.existsSync(fromEnv))
        return fromEnv;
    const candidate = path.resolve(process.cwd(), "../../config");
    return fs.existsSync(candidate) ? candidate : path.resolve(process.cwd(), "config");
};
const CONFIG_DIR = guessConfigDir();
export function loadJsonConfig(file, fallback) {
    const p = path.resolve(CONFIG_DIR, file);
    try {
        const raw = fs.readFileSync(p, "utf-8");
        return JSON.parse(raw);
    }
    catch {
        return fallback;
    }
}
