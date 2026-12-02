#!/usr/bin/env python3
"""Deterministic complete manual ZIP; Python 3 + Node 24, no pip/npm install.

Includes full CSS parsing, generated HTML checks and protected V13 source verification.
No third-party module runtime dependency or content migration.
"""
import argparse
import ast
import hashlib
import json
import pathlib
import re
import subprocess
import tempfile
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def run(args, cwd):
    result = subprocess.run(args, cwd=cwd, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(f"Command failed: {args!r}\n{result.stdout}\n{result.stderr}")
    return result.stdout


def tests(cwd):
    files = sorted(p.relative_to(cwd).as_posix() for p in (cwd / "tests").glob("*.test.mjs"))
    output = run(["node", "--test", "--test-reporter=tap", *files], cwd)
    totals = {key: int(re.search(rf"(?m)^# {key} (\d+)$", output).group(1))
              for key in ("tests", "pass", "fail", "skipped")}
    assert totals["tests"] == totals["pass"] and totals["fail"] == totals["skipped"] == 0
    return {**totals, "method": "offline adapters; not Foundry Core", "output": output}


def write_archive(archive, includes):
    entries = []
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name in sorted(includes):
            data = (ROOT / name).read_bytes()
            member = f'zft-compendium-visibility-manager/{name}'
            info = zipfile.ZipInfo(member, date_time=(2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
            entries.append({"path": member, "bytes": len(data), "sha256": digest(data)})
    return entries


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-dir", type=pathlib.Path, default=ROOT.parent / "dist")
    args = parser.parse_args()
    output = args.out_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((ROOT / "module.json").read_text())
    provenance = json.loads((ROOT / "BUILD-PROVENANCE.json").read_text())
    includes = json.loads((ROOT / "tools/package-files.json").read_text())
    assert len(includes) == len(set(includes))
    for name in includes:
        p = pathlib.PurePosixPath(name)
        assert not p.is_absolute() and ".." not in p.parts
        assert (ROOT / name).is_file() and not (ROOT / name).is_symlink(), name
    actual = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob("*")
              if p.is_file() and ".git" not in p.relative_to(ROOT).parts
              and "__pycache__" not in p.parts}
    assert actual == set(includes), f"Unclassified/missing source paths: {actual ^ set(includes)}"
    assert manifest["id"] == "zft-compendium-visibility-manager"
    version = manifest["version"]
    assert version == provenance["version"] == "14.0.0-dev.2"
    assert manifest["compatibility"] == {"minimum": "14", "maximum": "14"}
    source = (ROOT / "scripts/main.js").read_text()
    assert re.search(r'VERSION: "([^"]+)"', source).group(1) == version
    for name in manifest["esmodules"] + manifest["styles"]:
        assert name in includes
    for target in re.findall(r'"modules/zft-compendium-visibility-manager/([^"\n]+)"', source):
        assert target in includes, target
    for name in includes:
        if name.endswith(".json"):
            json.loads((ROOT / name).read_text())
        elif name.endswith((".js", ".mjs")):
            run(["node", "--check", str(ROOT / name)], ROOT)
        elif name.endswith(".py"):
            ast.parse((ROOT / name).read_text(), filename=name)
    protected = []
    for entry in provenance["protectedFiles"]:
        data = (ROOT / provenance["protectedReferenceRoot"] / entry["path"]).read_bytes()
        assert digest(data) == entry["sha256"], entry["path"]
        blob = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        assert blob == entry["gitBlob"], entry["path"]
        protected.append({"path": entry["path"], "sha256": digest(data), "status": "PASS"})
        if entry["path"] in ("LICENSE", "styles/zft-cvm.css"):
            assert digest((ROOT / entry["path"]).read_bytes()) == entry["sha256"]
    for name in includes:
        if name.endswith((".js", ".mjs")) and not name.startswith("reference/"):
            for target in re.findall(r"(?:from\s*|import\s*)['\"](\.[^'\"]+)['\"]", (ROOT / name).read_text()):
                assert (ROOT / name).parent.joinpath(target).resolve().is_file(), (name, target)
    source_ui = json.loads(run(["node", "tools/validate-ui.mjs"], ROOT))
    source_tests = tests(ROOT)
    archive = output / f'zft-compendium-visibility-manager-v{version}.zip'
    entries = write_archive(archive, includes)
    with tempfile.TemporaryDirectory(prefix="zft-cvm-determinism-") as temp:
        rebuilt = pathlib.Path(temp) / archive.name
        assert write_archive(rebuilt, includes) == entries
        assert rebuilt.read_bytes() == archive.read_bytes()
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        assert z.namelist() == [e["path"] for e in entries]
        assert "zft-compendium-visibility-manager/module.json" in z.namelist()
        assert {pathlib.PurePosixPath(x).parts[0] for x in z.namelist()} == {"zft-compendium-visibility-manager"}
        with tempfile.TemporaryDirectory(prefix="zft-compendium-visibility-manager-package-check-") as temp:
            z.extractall(temp)
            extracted = pathlib.Path(temp) / "zft-compendium-visibility-manager"
            for entry in entries:
                assert digest((pathlib.Path(temp) / entry["path"]).read_bytes()) == entry["sha256"]
            extracted_ui = json.loads(run(["node", "tools/validate-ui.mjs"], extracted))
            assert extracted_ui == source_ui
            extracted_tests = tests(extracted)
    report = {
        "module": manifest["id"], "version": version, "channel": "complete manual-install ZIP",
        "baseBranch": provenance["baseBranch"], "baseCommit": provenance["baseCommit"],
        "commit": None, "sourceState": "local uncommitted V14 changes; GitHub unchanged",
        "protectedV13": protected, "sourceUIChecks": source_ui, "extractedUIChecks": extracted_ui,
        "target": provenance["target"], "node": run(["node", "--version"], ROOT).strip(),
        "archive": archive.name, "archiveSha256": digest(archive.read_bytes()),
        "archiveBytes": archive.stat().st_size, "fileCount": len(entries), "files": entries,
        "checks": {"json": "PASS", "javascriptSyntax": "PASS", "pythonSyntax": "PASS",
                   "manifestAndRelativeImportPaths": "PASS", "versionConsistency": "PASS",
                   "completePackageInventory": "PASS", "zipCRCAndStructure": "PASS", "extractedHashes": "PASS", "deterministicArchive": "PASS"},
        "sourceTests": source_tests, "extractedTests": extracted_tests,
        "liveAcceptance": "NOT TESTED", "githubWrites": [], "deployment": False,
        "limitations": "Offline Foundry adapters and HTML/CSS structure only; no live Core/browser/role acceptance.",
        "classifications": {name: ("PROTECTED-REFERENCE" if name.startswith("reference/") else
            "RUNTIME-REQUIRED" if name in manifest["esmodules"] + manifest["styles"] + ["module.json"] else
            "LEGAL-REQUIRED" if name == "LICENSE" else "SOURCE-ONLY") for name in includes}
    }
    report_path = output / f'zft-compendium-visibility-manager-v{version}-build-report.json'
    report_path.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps({"archive": str(archive), "sha256": report["archiveSha256"],
                      "bytes": report["archiveBytes"], "files": len(entries),
                      "sourceTests": source_tests["pass"], "extractedTests": extracted_tests["pass"],
                      "report": str(report_path)}, indent=2))


if __name__ == "__main__":
    main()
