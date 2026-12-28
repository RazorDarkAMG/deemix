import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const rootDir = process.argv[2] || "/src";

function readJson(filePath) {
	return JSON.parse(readFileSync(filePath, "utf8"));
}

function writeJson(filePath, data) {
	writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

const overrides = {
	// Requested security overrides
	vite: ">=7.3.8",
	"cross-spawn": ">=7.1.0",
	"form-data": ">=4.0.4",
	"shell-quote": ">=1.9.0",
	cookie: "^0.7.2",
	"on-headers": "^1.1.0",
	// Additional transitive CVE remediations
	"brace-expansion@<1.1.12": ">=1.1.12",
	"brace-expansion@>=2.0.0 <2.0.2": ">=2.0.2",
	"path-to-regexp@<0.1.12": ">=0.1.12",
	"qs@<6.14.1": ">=6.14.1",
	"minimatch@<3.1.2": ">=3.1.2",
	"minimatch@>=9.0.0 <9.0.6": ">=9.0.6",
	"minimatch@>=10.0.0 <10.2.3": ">=10.2.3",
	"tar@<7.5.11": ">=7.5.11",
	"undici@<6.21.2": ">=6.21.2",
};

// 1. Patch root package.json and pnpm-workspace.yaml (pnpm v11 reads overrides from pnpm-workspace.yaml)
const rootPkgPath = join(rootDir, "package.json");
const rootPkg = readJson(rootPkgPath);

rootPkg.pnpm = rootPkg.pnpm || {};
rootPkg.pnpm.overrides = {
	...(rootPkg.pnpm.overrides || {}),
	...overrides,
};

writeJson(rootPkgPath, rootPkg);

const workspaceYamlPath = join(rootDir, "pnpm-workspace.yaml");
if (existsSync(workspaceYamlPath)) {
	let yaml = readFileSync(workspaceYamlPath, "utf8").trimEnd();
	const overridesBlock =
		"\n\noverrides:\n" +
		Object.entries(overrides)
			.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
			.join("\n") +
		"\n";
	writeFileSync(workspaceYamlPath, yaml + overridesBlock, "utf8");
}

// 2. Patch packages/webui/package.json
const webuiPkgPath = join(rootDir, "packages/webui/package.json");
const webuiPkg = readJson(webuiPkgPath);

// Update vite in devDependencies to match override
if (webuiPkg.devDependencies?.vite) {
	webuiPkg.devDependencies.vite = ">=7.3.8";
}

// Ensure express, cookie-parser, and express-session are patched to latest compatible versions
if (webuiPkg.dependencies?.express) {
	webuiPkg.dependencies.express = "^4.21.2";
}
if (webuiPkg.dependencies?.["cookie-parser"]) {
	webuiPkg.dependencies["cookie-parser"] = "^1.4.7";
}
if (webuiPkg.dependencies?.["express-session"]) {
	webuiPkg.dependencies["express-session"] = "^1.18.2";
}

// Move client-only build dependencies out of runtime dependencies so `pnpm deploy --prod`
// produces a minimal, low-attack-surface production node_modules tree.
const clientOnlyDeps = [
	"flag-icon-css",
	"lodash-es",
	"mitt",
	"pinia",
	"postcss",
	"svg-country-flags",
	"tailwindcss",
	"toastify-js",
	"vue",
	"vue-i18n",
	"vue-router",
];

webuiPkg.devDependencies = webuiPkg.devDependencies || {};
for (const dep of clientOnlyDeps) {
	if (webuiPkg.dependencies?.[dep]) {
		webuiPkg.devDependencies[dep] = webuiPkg.dependencies[dep];
		delete webuiPkg.dependencies[dep];
	}
}

// Ensure pnpm deploy includes compiled dist/ artifacts
webuiPkg.files = ["dist"];
writeJson(webuiPkgPath, webuiPkg);

// 3. Ensure workspace runtime libraries include dist/ when deployed
for (const rel of ["packages/deemix/package.json", "packages/deezer-sdk/package.json"]) {
	const pkgPath = join(rootDir, rel);
	if (existsSync(pkgPath)) {
		const pkg = readJson(pkgPath);
		pkg.files = ["dist"];
		writeJson(pkgPath, pkg);
	}
}

console.log("[patch-deps] Applied pnpm overrides and production packaging patches.");
