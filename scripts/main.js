console.log("[ZFT] 🛡️ v1.1.3 | Compendium Visibility Manager loading");

const ZFT_CVM = {
    ID: "zft-compendium-visibility-manager",
    VERSION: "1.1.3",
    SETTINGS: {
        POLICY: "policy",
        SNAPSHOTS: "snapshots",
        ENFORCE: "enforceOnReady"
    },
    ROLES: ["PLAYER", "TRUSTED"],
    LEVELS: ["INHERIT", "NONE", "LIMITED", "OBSERVER", "OWNER"],

    log(stage, ...args) {
        console.log(`[ZFT] ${stage} v${this.VERSION} |`, ...args);
    },

    warn(stage, ...args) {
        console.warn(`[ZFT] ${stage} v${this.VERSION} |`, ...args);
    },

    error(stage, ...args) {
        console.error(`[ZFT] ${stage} v${this.VERSION} |`, ...args);
    },

    assertGM() {
        if (!game.user?.isGM) {
            ui.notifications?.error("ZFT Compendium Visibility Manager is GM-only.");
            this.error("❌ Permission", "Rejected non-GM operation");
            return false;
        }
        return true;
    },

    clone(value) {
        return foundry.utils.deepClone(value);
    },

    normalizeOwnership(pack) {
        const ownership = pack?.ownership ?? {};
        return {
            PLAYER: ownership.PLAYER ?? "INHERIT",
            TRUSTED: ownership.TRUSTED ?? "INHERIT",
            ASSISTANT: ownership.ASSISTANT ?? "INHERIT",
            GAMEMASTER: ownership.GAMEMASTER ?? "INHERIT"
        };
    },

    buildWritableOwnership(pack, desiredOwnership = {}) {
        const rawOwnership = foundry.utils.deepClone(pack?.ownership ?? {});
        const valid = new Set(["INHERIT", "NONE", "LIMITED", "OBSERVER", "OWNER"]);

        /*
         * Foundry's native compendium ownership UI exposes the configurable
         * role tiers (Assistant GM, Trusted Player, Player). Gamemaster is not
         * user-configurable and must not be round-tripped through configure().
         *
         * Preserve every currently configured role exactly as Foundry reports
         * it, remove GAMEMASTER from the write payload, then override only
         * roles explicitly supplied by ZFT.
         */
        const payload = {};

        for (const [role, level] of Object.entries(rawOwnership)) {
            if (role === "GAMEMASTER") continue;

            if (!valid.has(level)) {
                throw new Error(`Invalid existing ${role} ownership level: ${level}`);
            }

            payload[role] = level;
        }

        for (const [role, level] of Object.entries(desiredOwnership ?? {})) {
            if (role === "GAMEMASTER") continue;
            if (level == null) continue;

            if (!valid.has(level)) {
                throw new Error(`Invalid desired ${role} ownership level: ${level}`);
            }

            payload[role] = level;
        }

        return payload;
    },

    packageName(pack) {
        const metadata = pack?.metadata ?? {};
        return metadata.packageName ??
            metadata.package ??
            pack?.collection?.split(".")?.[0] ??
            "unknown";
    },

    getPacks() {
        return [...game.packs.values()]
            .map(pack => ({
                pack,
                collection: pack.collection,
                title: pack.title,
                documentName: pack.documentName,
                packageName: this.packageName(pack),
                ownership: this.normalizeOwnership(pack)
            }))
            .sort((a, b) =>
                a.packageName.localeCompare(b.packageName) ||
                a.title.localeCompare(b.title)
            );
    },

    getPolicy() {
        return game.settings.get(this.ID, this.SETTINGS.POLICY) ?? {};
    },

    async setPolicy(policy) {
        await game.settings.set(this.ID, this.SETTINGS.POLICY, policy ?? {});
    },

    getSnapshots() {
        return game.settings.get(this.ID, this.SETTINGS.SNAPSHOTS) ?? [];
    },

    async setSnapshots(snapshots) {
        await game.settings.set(this.ID, this.SETTINGS.SNAPSHOTS, snapshots ?? []);
    },

    buildSnapshot(label = "Manual snapshot") {
        return {
            id: foundry.utils.randomID(),
            label,
            createdAt: new Date().toISOString(),
            foundry: game.version,
            system: `${game.system.id}@${game.system.version}`,
            packs: Object.fromEntries(
                this.getPacks().map(entry => [
                    entry.collection,
                    entry.ownership
                ])
            )
        };
    },

    async createSnapshot(label = "Manual snapshot") {
        if (!this.assertGM()) return null;

        const snapshots = this.getSnapshots();
        const snapshot = this.buildSnapshot(label);

        snapshots.unshift(snapshot);

        // Keep storage bounded.
        if (snapshots.length > 10) snapshots.length = 10;

        await this.setSnapshots(snapshots);
        this.log("📸 Snapshot", `Created "${snapshot.label}" with ${Object.keys(snapshot.packs).length} packs`);
        ui.notifications?.info(`ZFT snapshot created: ${snapshot.label}`);
        return snapshot;
    },

    getDesiredOwnership(entry, policy = this.getPolicy()) {
        const configured = policy?.[entry.collection];
        if (!configured) return null;

        const current = entry.ownership;

        return {
            ...current,
            PLAYER: configured.PLAYER ?? current.PLAYER,
            TRUSTED: configured.TRUSTED ?? current.TRUSTED
        };
    },

    buildDiff(policy = this.getPolicy()) {
        const changes = [];

        for (const entry of this.getPacks()) {
            const desired = this.getDesiredOwnership(entry, policy);
            if (!desired) continue;

            const roleChanges = {};
            for (const role of this.ROLES) {
                if (entry.ownership[role] !== desired[role]) {
                    roleChanges[role] = {
                        from: entry.ownership[role],
                        to: desired[role]
                    };
                }
            }

            if (Object.keys(roleChanges).length) {
                changes.push({
                    collection: entry.collection,
                    title: entry.title,
                    packageName: entry.packageName,
                    changes: roleChanges,
                    desired
                });
            }
        }

        return changes;
    },

    getEntryStatus(entry, policy = this.getPolicy()) {
        const managed = policy?.[entry.collection];

        if (!managed) {
            return {
                state: "unmanaged",
                label: "Unmanaged",
                pending: false
            };
        }

        const desired = this.getDesiredOwnership(entry, policy);
        const pending = this.ROLES.some(role => entry.ownership[role] !== desired?.[role]);

        return pending
            ? { state: "pending", label: "Pending", pending: true }
            : { state: "compliant", label: "Compliant", pending: false };
    },

    buildEntryDiff(collection, policy = this.getPolicy()) {
        const entry = this.getPacks().find(pack => pack.collection === collection);
        if (!entry) return null;

        const desired = this.getDesiredOwnership(entry, policy);
        if (!desired) return null;

        const changes = {};
        for (const role of this.ROLES) {
            if (entry.ownership[role] !== desired[role]) {
                changes[role] = {
                    from: entry.ownership[role],
                    to: desired[role]
                };
            }
        }

        if (!Object.keys(changes).length) return null;

        return {
            collection: entry.collection,
            title: entry.title,
            packageName: entry.packageName,
            changes,
            desired
        };
    },

    async applyCollections(collections, { snapshot = true, label = "Automatic pre-apply snapshot" } = {}) {
        if (!this.assertGM()) {
            return {
                attempted: 0,
                succeeded: 0,
                failed: 0,
                results: [],
                failures: []
            };
        }

        const uniqueCollections = [...new Set(collections ?? [])];
        const diffs = uniqueCollections
            .map(collection => this.buildEntryDiff(collection))
            .filter(Boolean);

        if (!diffs.length) {
            ui.notifications?.info("ZFT: No selected compendium changes are required.");
            this.log("✅ Apply selected", "No changes required");

            return {
                attempted: 0,
                succeeded: 0,
                failed: 0,
                results: [],
                failures: []
            };
        }

        if (snapshot) {
            await this.createSnapshot(label);
        }

        this.log("🛠️ Apply selected", `Applying ${diffs.length} pack change(s)`);

        const results = [];
        for (const change of diffs) {
            results.push(await this.applyOwnership(change.collection, change.desired));
        }

        const failures = results.filter(result => !result.ok);
        const succeeded = results.length - failures.length;

        const summary = {
            attempted: results.length,
            succeeded,
            failed: failures.length,
            results,
            failures
        };

        if (failures.length) {
            ui.notifications?.error(
                `ZFT: ${failures.length} of ${results.length} selected pack update(s) failed. Check console.`
            );

            this.error(
                "❌ Apply selected complete",
                `${succeeded}/${results.length} succeeded | ${failures.length} failed`,
                failures
            );
        } else {
            ui.notifications?.info(
                `ZFT: Applied ${succeeded} selected compendium change(s).`
            );

            this.log(
                "✅ Apply selected complete",
                `${succeeded}/${results.length} pack(s) updated successfully`
            );
        }

        ui.compendium?.render?.(true);
        return summary;
    },

    async applyOwnership(collection, ownership) {
        const pack = game.packs.get(collection);

        if (!pack) {
            this.warn("⚠️ Missing pack", collection);
            return { ok: false, collection, reason: "missing" };
        }

        let payload;

        try {
            payload = this.buildWritableOwnership(pack, ownership);
        } catch (error) {
            this.error("❌ Ownership serialization", collection, error);
            return {
                ok: false,
                collection,
                reason: "invalid-ownership",
                error
            };
        }

        const before = this.normalizeOwnership(pack);

        this.log(
            "🔧 Ownership write",
            `${collection} | PLAYER ${before.PLAYER} → ${payload.PLAYER ?? before.PLAYER} | ` +
            `TRUSTED ${before.TRUSTED} → ${payload.TRUSTED ?? before.TRUSTED} | ` +
            `ASSISTANT preserved=${payload.ASSISTANT ?? "(unset)"} | GAMEMASTER omitted`,
            payload
        );

        try {
            await pack.configure({ ownership: payload });

            const after = this.normalizeOwnership(pack);

            const expectedPlayer = ownership?.PLAYER;
            const expectedTrusted = ownership?.TRUSTED;

            const playerMatches =
                expectedPlayer == null ||
                after.PLAYER === expectedPlayer;

            const trustedMatches =
                expectedTrusted == null ||
                after.TRUSTED === expectedTrusted;

            if (!playerMatches || !trustedMatches) {
                const error = new Error(
                    `Post-write verification failed: PLAYER=${after.PLAYER}, TRUSTED=${after.TRUSTED}`
                );

                this.error(
                    "❌ Ownership verification",
                    collection,
                    {
                        expectedManaged: {
                            PLAYER: expectedPlayer,
                            TRUSTED: expectedTrusted
                        },
                        payload,
                        actual: after
                    },
                    error
                );

                return {
                    ok: false,
                    collection,
                    reason: "verification-failed",
                    error,
                    expected: {
                        PLAYER: expectedPlayer,
                        TRUSTED: expectedTrusted
                    },
                    payload,
                    actual: after
                };
            }

            this.log(
                "✅ Ownership applied",
                `${collection} | PLAYER=${after.PLAYER} | TRUSTED=${after.TRUSTED}`
            );

            return {
                ok: true,
                collection,
                before,
                after,
                payload
            };
        } catch (error) {
            this.error(
                "❌ Apply failure",
                collection,
                { payload, current: before },
                error
            );

            return {
                ok: false,
                collection,
                reason: "configure-failed",
                error,
                payload,
                current: before
            };
        }
    },

    async applyPolicy({ snapshot = true } = {}) {
        if (!this.assertGM()) return;

        const diff = this.buildDiff();

        if (!diff.length) {
            ui.notifications?.info("ZFT: No compendium visibility changes are required.");
            this.log("✅ Policy", "No changes required");
            return;
        }

        if (snapshot) {
            await this.createSnapshot("Automatic pre-apply snapshot");
        }

        this.log("🛠️ Apply", `Applying ${diff.length} pack changes`);

        const results = [];
        for (const change of diff) {
            results.push(await this.applyOwnership(change.collection, change.desired));
        }

        const failed = results.filter(r => !r.ok);

        if (failed.length) {
            ui.notifications?.error(`ZFT: ${failed.length} pack update(s) failed. Check console.`);
            this.error("❌ Apply complete", `${failed.length}/${results.length} failed`, failed);
        } else {
            ui.notifications?.info(`ZFT: Applied visibility policy to ${results.length} pack(s).`);
            this.log("✅ Apply complete", `${results.length} pack(s) updated successfully`);
        }

        ui.compendium?.render?.(true);
        return results;
    },

    async restoreSnapshot(snapshotId) {
        if (!this.assertGM()) return;

        const snapshot = this.getSnapshots().find(s => s.id === snapshotId);
        if (!snapshot) {
            ui.notifications?.error("ZFT: Snapshot not found.");
            this.error("❌ Restore", "Snapshot not found", snapshotId);
            return;
        }

        await this.createSnapshot(`Automatic pre-restore snapshot (${snapshot.label})`);

        const changes = Object.entries(snapshot.packs ?? {});
        this.log("♻️ Restore", `Restoring ${changes.length} pack ownership records from "${snapshot.label}"`);

        const results = [];
        for (const [collection, ownership] of changes) {
            if (!game.packs.has(collection)) {
                this.warn("⚠️ Restore skip", `Pack no longer exists: ${collection}`);
                continue;
            }
            results.push(await this.applyOwnership(collection, ownership));
        }

        const failed = results.filter(r => !r.ok);
        if (failed.length) {
            ui.notifications?.error(`ZFT: Restore completed with ${failed.length} failure(s).`);
        } else {
            ui.notifications?.info(`ZFT: Restored snapshot "${snapshot.label}".`);
        }

        ui.compendium?.render?.(true);
        this.log("✅ Restore complete", snapshot.label);
    },

    exportPolicy() {
        if (!this.assertGM()) return;

        const payload = {
            module: this.ID,
            version: this.VERSION,
            exportedAt: new Date().toISOString(),
            policy: this.getPolicy()
        };

        saveDataToFile(
            JSON.stringify(payload, null, 2),
            "application/json",
            `zft-cvm-policy-${Date.now()}.json`
        );

        this.log("💾 Export", `${Object.keys(payload.policy).length} policy entries exported`);
    },

    async importPolicy(file) {
        if (!this.assertGM() || !file) return;

        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const incoming = parsed?.policy ?? parsed;

            if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
                throw new Error("Policy JSON must contain an object.");
            }

            const clean = {};
            for (const [collection, ownership] of Object.entries(incoming)) {
                if (!ownership || typeof ownership !== "object") continue;

                const entry = {};
                for (const role of this.ROLES) {
                    const level = ownership[role];
                    if (this.LEVELS.includes(level)) entry[role] = level;
                }

                if (Object.keys(entry).length) clean[collection] = entry;
            }

            await this.setPolicy(clean);
            this.log("📥 Import", `${Object.keys(clean).length} policy entries imported`);
            ui.notifications?.info(`ZFT: Imported ${Object.keys(clean).length} policy entries.`);
            ZFTCompendiumVisibilityApp.instance?.render(true);
        } catch (error) {
            this.error("❌ Import", error);
            ui.notifications?.error(`ZFT: Policy import failed: ${error.message}`);
        }
    },

    async enforcePolicy() {
        if (!this.assertGM()) return;

        const diff = this.buildDiff();

        if (!diff.length) {
            this.log("✅ Enforcement", "Policy already satisfied");
            return;
        }

        this.log("🔒 Enforcement", `${diff.length} drifted pack(s) detected`);
        await this.applyPolicy({ snapshot: true });
    }
};

class ZFTCompendiumVisibilityApp extends foundry.applications.api.ApplicationV2 {
    static instance;

    static DEFAULT_OPTIONS = {
        id: "zft-cvm",
        tag: "div",
        classes: ["zft-cvm"],
        window: {
            title: "ZFT Compendium Visibility Manager",
            icon: "fa-solid fa-shield-halved",
            resizable: true
        },
        position: {
            width: 1320,
            height: 820
        }
    };

    constructor(options = {}) {
        super(options);
        ZFTCompendiumVisibilityApp.instance = this;

        this.search = "";
        this.packageFilter = "ALL";
        this.typeFilter = "ALL";
        this.visibilityFilter = "ALL";
        this.viewMode = "PACKAGE";
        this.selected = new Set();
        this.expandedPackages = new Set();
    }

    _escape(value) {
        return foundry.utils.escapeHTML(String(value ?? ""));
    }

    _policySelect(role, managed) {
        const options = [
            ["UNMANAGED", "No Policy"],
            ...ZFT_CVM.LEVELS.map(level => [level, level])
        ];

        const selected = managed?.[role] ?? "UNMANAGED";

        return `
            <select class="zft-policy-select" data-role="${role}">
                ${options.map(([value, label]) =>
                    `<option value="${value}" ${selected === value ? "selected" : ""}>${label}</option>`
                ).join("")}
            </select>
        `;
    }

    _packagePolicySelect(role) {
        const options = [
            ["NO_CHANGE", "No Change"],
            ...ZFT_CVM.LEVELS.map(level => [level, level])
        ];

        return `
            <select class="zft-package-policy-select" data-role="${role}">
                ${options.map(([value, label]) =>
                    `<option value="${value}">${label}</option>`
                ).join("")}
            </select>
        `;
    }

    _entryIsExposed(entry) {
        return ["LIMITED", "OBSERVER", "OWNER"].includes(entry.ownership.PLAYER) ||
            ["LIMITED", "OBSERVER", "OWNER"].includes(entry.ownership.TRUSTED);
    }

    _filteredEntries() {
        const policy = ZFT_CVM.getPolicy();
        const needle = this.search.trim().toLowerCase();

        return ZFT_CVM.getPacks().filter(entry => {
            const managed = policy?.[entry.collection];
            const status = ZFT_CVM.getEntryStatus(entry, policy);

            if (needle) {
                const haystack = [
                    entry.collection,
                    entry.title,
                    entry.packageName,
                    entry.documentName
                ].join(" ").toLowerCase();

                if (!haystack.includes(needle)) return false;
            }

            if (this.packageFilter !== "ALL" && entry.packageName !== this.packageFilter) return false;
            if (this.typeFilter !== "ALL" && entry.documentName !== this.typeFilter) return false;

            if (this.visibilityFilter === "MANAGED" && !managed) return false;
            if (this.visibilityFilter === "UNMANAGED" && managed) return false;
            if (this.visibilityFilter === "PENDING" && status.state !== "pending") return false;
            if (this.visibilityFilter === "COMPLIANT" && status.state !== "compliant") return false;
            if (this.visibilityFilter === "EXPOSED" && !this._entryIsExposed(entry)) return false;

            return true;
        });
    }

    _statusBadge(status) {
        return `<span class="zft-status zft-status-${status.state}">${this._escape(status.label)}</span>`;
    }

    _currentCell(entry) {
        return `
            <div class="zft-permission-pair">
                <span class="zft-role">P</span>
                <code>${this._escape(entry.ownership.PLAYER)}</code>
            </div>
            <div class="zft-permission-pair">
                <span class="zft-role">T</span>
                <code>${this._escape(entry.ownership.TRUSTED)}</code>
            </div>
        `;
    }

    _desiredCell(entry, managed) {
        return `
            <div class="zft-policy-line">
                <span class="zft-role">P</span>
                ${this._policySelect("PLAYER", managed)}
            </div>
            <div class="zft-policy-line">
                <span class="zft-role">T</span>
                ${this._policySelect("TRUSTED", managed)}
            </div>
        `;
    }

    _buildEntryRow(entry, policy, { packageChild = false } = {}) {
        const managed = policy?.[entry.collection];
        const status = ZFT_CVM.getEntryStatus(entry, policy);
        const selected = this.selected.has(entry.collection);
        const canApply = status.state === "pending";

        return `
            <tr
                data-collection="${this._escape(entry.collection)}"
                class="${selected ? "zft-selected-row" : ""} ${packageChild ? "zft-package-child" : ""}"
            >
                <td class="zft-select-col">
                    <input type="checkbox" class="zft-row-select" ${selected ? "checked" : ""}>
                </td>
                <td>
                    <strong>${this._escape(entry.title)}</strong>
                    <div class="zft-muted">${this._escape(entry.collection)}</div>
                </td>
                ${packageChild ? "" : `<td>${this._escape(entry.packageName)}</td>`}
                <td>${this._escape(entry.documentName)}</td>
                <td class="zft-current-cell">${this._currentCell(entry)}</td>
                <td class="zft-desired-cell">${this._desiredCell(entry, managed)}</td>
                <td>${this._statusBadge(status)}</td>
                <td class="zft-row-actions">
                    <button type="button" data-action="apply-row" ${canApply ? "" : "disabled"}>Apply</button>
                    <button type="button" data-action="hide-row">Set Hidden</button>
                    <button type="button" data-action="remove-policy" ${managed ? "" : "disabled"}>Remove Policy</button>
                </td>
            </tr>
        `;
    }

    _groupEntries(entries) {
        const groups = new Map();

        for (const entry of entries) {
            if (!groups.has(entry.packageName)) groups.set(entry.packageName, []);
            groups.get(entry.packageName).push(entry);
        }

        return [...groups.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([packageName, packs]) => ({ packageName, packs }));
    }

    _packageSummary(packs, policy) {
        let exposed = 0;
        let hidden = 0;
        let pending = 0;
        let compliant = 0;
        let unmanaged = 0;

        for (const entry of packs) {
            if (this._entryIsExposed(entry)) exposed++;
            else hidden++;

            const status = ZFT_CVM.getEntryStatus(entry, policy);
            if (status.state === "pending") pending++;
            else if (status.state === "compliant") compliant++;
            else unmanaged++;
        }

        return { exposed, hidden, pending, compliant, unmanaged };
    }

    _buildPackageRows(entries, policy) {
        const groups = this._groupEntries(entries);

        if (!groups.length) {
            return `<tr><td colspan="8" class="zft-empty">No compendiums match the current filters.</td></tr>`;
        }

        return groups.map(({ packageName, packs }) => {
            const summary = this._packageSummary(packs, policy);
            const expanded = this.expandedPackages.has(packageName);
            const selectedCount = packs.filter(entry => this.selected.has(entry.collection)).length;
            const allSelected = selectedCount === packs.length && packs.length > 0;
            const packageKey = this._escape(packageName);

            const childRows = expanded
                ? packs.map(entry => this._buildEntryRow(entry, policy, { packageChild: true })).join("")
                : "";

            return `
                <tr class="zft-package-row" data-package="${packageKey}">
                    <td class="zft-select-col">
                        <input
                            type="checkbox"
                            class="zft-package-select"
                            title="Select all packs in this package"
                            ${allSelected ? "checked" : ""}
                        >
                    </td>
                    <td colspan="2">
                        <button
                            type="button"
                            class="zft-package-toggle"
                            data-action="toggle-package"
                            aria-expanded="${expanded}"
                            title="${expanded ? "Collapse package" : "Expand package"}"
                        >
                            <i class="fa-solid fa-chevron-${expanded ? "down" : "right"}"></i>
                        </button>
                        <strong class="zft-package-name">${packageKey}</strong>
                        <span class="zft-package-count">${packs.length} pack${packs.length === 1 ? "" : "s"}</span>
                    </td>
                    <td colspan="2">
                        <div class="zft-package-summary">
                            <span><strong>${summary.exposed}</strong> exposed</span>
                            <span><strong>${summary.hidden}</strong> hidden</span>
                            <span><strong>${summary.pending}</strong> pending</span>
                            <span><strong>${summary.unmanaged}</strong> unmanaged</span>
                        </div>
                    </td>
                    <td>
                        <div class="zft-package-policy">
                            <div class="zft-policy-line">
                                <span class="zft-role">P</span>
                                ${this._packagePolicySelect("PLAYER")}
                            </div>
                            <div class="zft-policy-line">
                                <span class="zft-role">T</span>
                                ${this._packagePolicySelect("TRUSTED")}
                            </div>
                        </div>
                    </td>
                    <td>
                        ${summary.pending
                            ? `<span class="zft-status zft-status-pending">${summary.pending} Pending</span>`
                            : `<span class="zft-status zft-status-${summary.unmanaged === packs.length ? "unmanaged" : "compliant"}">${summary.unmanaged === packs.length ? "Unmanaged" : "Stable"}</span>`
                        }
                    </td>
                    <td class="zft-row-actions zft-package-actions">
                        <button type="button" data-action="stage-package-policy" title="Stage package dropdown values without applying them">Stage Only</button>
                        <button type="button" data-action="hide-package">Set Hidden</button>
                        <button type="button" data-action="remove-package-policy">Remove Policy</button>
                        <button type="button" data-action="apply-package">Apply Package</button>
                    </td>
                </tr>
                ${childRows}
            `;
        }).join("");
    }

    _buildFlatRows(entries, policy) {
        return entries.length
            ? entries.map(entry => this._buildEntryRow(entry, policy)).join("")
            : `<tr><td colspan="8" class="zft-empty">No compendiums match the current filters.</td></tr>`;
    }

    _buildHtml() {
        const policy = ZFT_CVM.getPolicy();
        const all = ZFT_CVM.getPacks();
        const entries = this._filteredEntries();
        const diff = ZFT_CVM.buildDiff();

        const packages = [...new Set(all.map(entry => entry.packageName))].sort();
        const types = [...new Set(all.map(entry => entry.documentName))].sort();
        const snapshots = ZFT_CVM.getSnapshots();

        const currentCollections = new Set(all.map(entry => entry.collection));
        for (const collection of [...this.selected]) {
            if (!currentCollections.has(collection)) this.selected.delete(collection);
        }

        const rows = this.viewMode === "PACKAGE"
            ? this._buildPackageRows(entries, policy)
            : this._buildFlatRows(entries, policy);

        const snapshotOptions = snapshots.length
            ? snapshots.map(snapshot =>
                `<option value="${this._escape(snapshot.id)}">${this._escape(snapshot.createdAt)} — ${this._escape(snapshot.label)}</option>`
            ).join("")
            : `<option value="">No snapshots</option>`;

        return `
            <div class="zft-cvm-shell">
                <section class="zft-view-mode">
                    <span class="zft-view-label">View:</span>
                    <button
                        type="button"
                        data-action="view-package"
                        class="${this.viewMode === "PACKAGE" ? "active" : ""}"
                    >Package View</button>
                    <button
                        type="button"
                        data-action="view-flat"
                        class="${this.viewMode === "FLAT" ? "active" : ""}"
                    >Flat View</button>
                </section>

                <section class="zft-toolbar">
                    <input type="search" class="zft-search" placeholder="Search pack, collection, package..." value="${this._escape(this.search)}">

                    <select class="zft-package-filter">
                        <option value="ALL">All Packages</option>
                        ${packages.map(packageName =>
                            `<option value="${this._escape(packageName)}" ${this.packageFilter === packageName ? "selected" : ""}>${this._escape(packageName)}</option>`
                        ).join("")}
                    </select>

                    <select class="zft-type-filter">
                        <option value="ALL">All Types</option>
                        ${types.map(type =>
                            `<option value="${this._escape(type)}" ${this.typeFilter === type ? "selected" : ""}>${this._escape(type)}</option>`
                        ).join("")}
                    </select>

                    <select class="zft-visibility-filter">
                        <option value="ALL" ${this.visibilityFilter === "ALL" ? "selected" : ""}>All Statuses</option>
                        <option value="EXPOSED" ${this.visibilityFilter === "EXPOSED" ? "selected" : ""}>Currently Exposed</option>
                        <option value="PENDING" ${this.visibilityFilter === "PENDING" ? "selected" : ""}>Pending</option>
                        <option value="COMPLIANT" ${this.visibilityFilter === "COMPLIANT" ? "selected" : ""}>Compliant</option>
                        <option value="MANAGED" ${this.visibilityFilter === "MANAGED" ? "selected" : ""}>Managed</option>
                        <option value="UNMANAGED" ${this.visibilityFilter === "UNMANAGED" ? "selected" : ""}>Unmanaged</option>
                    </select>
                </section>

                <section class="zft-summary">
                    <span><strong>${all.length}</strong> total</span>
                    <span><strong>${Object.keys(policy).length}</strong> managed</span>
                    <span><strong>${diff.length}</strong> pending</span>
                    <span><strong>${this.selected.size}</strong> selected</span>
                    <span><strong>${entries.length}</strong> shown</span>
                    <span><strong>${this._groupEntries(entries).length}</strong> packages shown</span>
                </section>

                <section class="zft-action-bar">
                    <div class="zft-action-group">
                        <strong>Selected:</strong>
                        <button type="button" data-action="select-filtered">Select Filtered</button>
                        <button type="button" data-action="clear-selection" ${this.selected.size ? "" : "disabled"}>Clear Selection</button>
                        <button type="button" data-action="hide-selected" ${this.selected.size ? "" : "disabled"}>Set Hidden</button>
                        <button type="button" data-action="remove-selected-policy" ${this.selected.size ? "" : "disabled"}>Remove Policy</button>
                        <button type="button" data-action="apply-selected" ${this.selected.size ? "" : "disabled"}>Apply Selected</button>
                    </div>

                    <div class="zft-action-group">
                        <strong>All Policy:</strong>
                        <button type="button" data-action="snapshot">Snapshot</button>
                        <button type="button" data-action="dry-run">Dry Run</button>
                        <button type="button" data-action="apply-policy" ${diff.length ? "" : "disabled"}>Apply All Pending</button>
                        <button type="button" data-action="export-policy">Export</button>
                        <label class="zft-import-label">
                            Import
                            <input type="file" class="zft-import-policy" accept=".json,application/json">
                        </label>
                    </div>
                </section>

                <section class="zft-restore">
                    <select class="zft-snapshot-select">${snapshotOptions}</select>
                    <button type="button" data-action="restore-snapshot" ${snapshots.length ? "" : "disabled"}>Restore Snapshot</button>
                </section>

                <div class="zft-help-strip">
                    <strong>Package View</strong> groups Foundry compendiums by owning package.
                    Choose PLAYER/TRUSTED values and click <strong>Apply Package</strong> to stage and apply them in one operation.
                    <strong>Stage Only</strong> stores the package choices without writing Foundry permissions.
                    Expand a package to inspect or override individual compendiums.
                </div>

                <div class="zft-table-wrap">
                    <table class="zft-table ${this.viewMode === "PACKAGE" ? "zft-package-table" : "zft-flat-table"}">
                        <thead>
                            <tr>
                                <th class="zft-select-col">
                                    <input type="checkbox" class="zft-select-visible" title="Select all currently shown compendiums">
                                </th>
                                <th>Compendium / Package</th>
                                ${this.viewMode === "FLAT" ? "<th>Package</th>" : ""}
                                <th>Type</th>
                                <th>Current</th>
                                <th>Desired</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    async _renderHTML(_context, _options) {
        const wrapper = document.createElement("div");
        wrapper.innerHTML = this._buildHtml();
        return wrapper.firstElementChild;
    }

    _replaceHTML(result, content, _options) {
        content.replaceChildren(result);
    }

    async _confirm(title, content, yesLabel) {
        return foundry.applications.api.DialogV2.confirm({
            window: { title },
            content,
            yes: { label: yesLabel },
            no: { label: "Cancel" }
        });
    }

    async _setPolicyForCollections(collections, updater, logLabel) {
        const next = ZFT_CVM.clone(ZFT_CVM.getPolicy());

        for (const collection of collections) {
            updater(next, collection);
        }

        await ZFT_CVM.setPolicy(next);
        ZFT_CVM.log("📝 Policy", logLabel);
        this.render({ force: true });
    }

    _packageEntries(packageName) {
        return ZFT_CVM.getPacks().filter(entry => entry.packageName === packageName);
    }

    async _onRender(context, options) {
        await super._onRender(context, options);

        const html = this.element;
        if (!html) {
            ZFT_CVM.error("❌ UI", "ApplicationV2 rendered without an element");
            return;
        }

        const qs = selector => html.querySelector(selector);
        const qsa = selector => [...html.querySelectorAll(selector)];

        qs("[data-action='view-package']")?.addEventListener("click", () => {
            this.viewMode = "PACKAGE";
            ZFT_CVM.log("🗂️ View", "Switched to Package View");
            this.render({ force: true });
        });

        qs("[data-action='view-flat']")?.addEventListener("click", () => {
            this.viewMode = "FLAT";
            ZFT_CVM.log("📋 View", "Switched to Flat View");
            this.render({ force: true });
        });

        qs(".zft-search")?.addEventListener("input", event => {
            this.search = event.currentTarget.value;
            this.render({ force: true });
        });

        qs(".zft-package-filter")?.addEventListener("change", event => {
            this.packageFilter = event.currentTarget.value;
            this.render({ force: true });
        });

        qs(".zft-type-filter")?.addEventListener("change", event => {
            this.typeFilter = event.currentTarget.value;
            this.render({ force: true });
        });

        qs(".zft-visibility-filter")?.addEventListener("change", event => {
            this.visibilityFilter = event.currentTarget.value;
            this.render({ force: true });
        });

        for (const button of qsa("[data-action='toggle-package']")) {
            button.addEventListener("click", event => {
                const packageName = event.currentTarget.closest("[data-package]")?.dataset?.package;
                if (!packageName) return;

                if (this.expandedPackages.has(packageName)) this.expandedPackages.delete(packageName);
                else this.expandedPackages.add(packageName);

                ZFT_CVM.log(
                    "🗂️ Package",
                    `${this.expandedPackages.has(packageName) ? "Expanded" : "Collapsed"} ${packageName}`
                );
                this.render({ force: true });
            });
        }

        for (const checkbox of qsa(".zft-package-select")) {
            checkbox.addEventListener("change", event => {
                const packageName = event.currentTarget.closest("[data-package]")?.dataset?.package;
                if (!packageName) return;

                const entries = this._packageEntries(packageName);

                if (event.currentTarget.checked) {
                    for (const entry of entries) this.selected.add(entry.collection);
                } else {
                    for (const entry of entries) this.selected.delete(entry.collection);
                }

                ZFT_CVM.log("☑️ Package selection", `${packageName} | ${this.selected.size} total selected`);
                this.render({ force: true });
            });
        }

        for (const checkbox of qsa(".zft-row-select")) {
            checkbox.addEventListener("change", event => {
                const collection = event.currentTarget.closest("tr")?.dataset?.collection;
                if (!collection) return;

                if (event.currentTarget.checked) this.selected.add(collection);
                else this.selected.delete(collection);

                ZFT_CVM.log("☑️ Selection", `${this.selected.size} pack(s) selected`);
                this.render({ force: true });
            });
        }

        qs(".zft-select-visible")?.addEventListener("change", event => {
            const visible = this._filteredEntries().map(entry => entry.collection);

            if (event.currentTarget.checked) {
                for (const collection of visible) this.selected.add(collection);
            } else {
                for (const collection of visible) this.selected.delete(collection);
            }

            ZFT_CVM.log("☑️ Selection", `${this.selected.size} pack(s) selected`);
            this.render({ force: true });
        });

        qs("[data-action='select-filtered']")?.addEventListener("click", () => {
            for (const entry of this._filteredEntries()) this.selected.add(entry.collection);
            ZFT_CVM.log("☑️ Selection", `${this.selected.size} pack(s) selected after Select Filtered`);
            this.render({ force: true });
        });

        qs("[data-action='clear-selection']")?.addEventListener("click", () => {
            this.selected.clear();
            ZFT_CVM.log("☑️ Selection", "Selection cleared");
            this.render({ force: true });
        });

        for (const select of qsa(".zft-policy-select")) {
            select.addEventListener("change", async event => {
                const row = event.currentTarget.closest("tr");
                const collection = row?.dataset?.collection;
                const role = event.currentTarget.dataset.role;
                const value = event.currentTarget.value;

                if (!collection || !ZFT_CVM.ROLES.includes(role)) return;

                const next = ZFT_CVM.clone(ZFT_CVM.getPolicy());

                if (value === "UNMANAGED") {
                    if (next[collection]) {
                        delete next[collection][role];
                        if (!Object.keys(next[collection]).length) delete next[collection];
                    }
                } else {
                    next[collection] ??= {};
                    next[collection][role] = value;
                }

                await ZFT_CVM.setPolicy(next);
                ZFT_CVM.log("📝 Policy", `${collection} ${role} => ${value}`);
                this.render({ force: true });
            });
        }

        for (const button of qsa("[data-action='stage-package-policy']")) {
            button.addEventListener("click", async event => {
                const row = event.currentTarget.closest("[data-package]");
                const packageName = row?.dataset?.package;
                if (!packageName) return;

                const player = row.querySelector(".zft-package-policy-select[data-role='PLAYER']")?.value ?? "NO_CHANGE";
                const trusted = row.querySelector(".zft-package-policy-select[data-role='TRUSTED']")?.value ?? "NO_CHANGE";

                if (player === "NO_CHANGE" && trusted === "NO_CHANGE") {
                    ui.notifications?.info("ZFT: Choose a PLAYER and/or TRUSTED package policy first.");
                    return;
                }

                const entries = this._packageEntries(packageName);
                const next = ZFT_CVM.clone(ZFT_CVM.getPolicy());

                for (const entry of entries) {
                    next[entry.collection] ??= {};
                    if (player !== "NO_CHANGE") next[entry.collection].PLAYER = player;
                    if (trusted !== "NO_CHANGE") next[entry.collection].TRUSTED = trusted;
                }

                await ZFT_CVM.setPolicy(next);
                ZFT_CVM.log(
                    "📦 Package policy",
                    `${packageName} | ${entries.length} pack(s) staged | PLAYER=${player} TRUSTED=${trusted}`
                );
                ui.notifications?.info(`ZFT: Staged policy for ${entries.length} pack(s) in ${packageName}.`);
                this.render({ force: true });
            });
        }

        for (const button of qsa("[data-action='hide-package']")) {
            button.addEventListener("click", async event => {
                const packageName = event.currentTarget.closest("[data-package]")?.dataset?.package;
                if (!packageName) return;

                const entries = this._packageEntries(packageName);
                await this._setPolicyForCollections(
                    entries.map(entry => entry.collection),
                    (policy, id) => policy[id] = { PLAYER: "NONE", TRUSTED: "NONE" },
                    `${packageName} | ${entries.length} package pack(s) => PLAYER NONE / TRUSTED NONE`
                );
            });
        }

        for (const button of qsa("[data-action='remove-package-policy']")) {
            button.addEventListener("click", async event => {
                const packageName = event.currentTarget.closest("[data-package]")?.dataset?.package;
                if (!packageName) return;

                const entries = this._packageEntries(packageName);
                await this._setPolicyForCollections(
                    entries.map(entry => entry.collection),
                    (policy, id) => delete policy[id],
                    `${packageName} | policy removed from ${entries.length} pack(s)`
                );
            });
        }

        for (const button of qsa("[data-action='apply-package']")) {
            button.addEventListener("click", async event => {
                const row = event.currentTarget.closest("[data-package]");
                const packageName = row?.dataset?.package;
                if (!packageName) return;

                const entries = this._packageEntries(packageName);

                const player = row.querySelector(
                    ".zft-package-policy-select[data-role='PLAYER']"
                )?.value ?? "NO_CHANGE";

                const trusted = row.querySelector(
                    ".zft-package-policy-select[data-role='TRUSTED']"
                )?.value ?? "NO_CHANGE";

                const hasDirectPackageSelection =
                    player !== "NO_CHANGE" ||
                    trusted !== "NO_CHANGE";

                if (hasDirectPackageSelection) {
                    const next = ZFT_CVM.clone(ZFT_CVM.getPolicy());

                    for (const entry of entries) {
                        next[entry.collection] ??= {};

                        if (player !== "NO_CHANGE") {
                            next[entry.collection].PLAYER = player;
                        }

                        if (trusted !== "NO_CHANGE") {
                            next[entry.collection].TRUSTED = trusted;
                        }
                    }

                    await ZFT_CVM.setPolicy(next);

                    ZFT_CVM.log(
                        "📦 Package apply stage",
                        `${packageName} | ${entries.length} pack(s) staged automatically | ` +
                        `PLAYER=${player} TRUSTED=${trusted}`
                    );
                }

                const pending = entries
                    .map(entry => ZFT_CVM.buildEntryDiff(entry.collection))
                    .filter(Boolean);

                if (!pending.length) {
                    ui.notifications?.info(
                        `ZFT: ${packageName} has no pending compendium changes.`
                    );

                    ZFT_CVM.log(
                        "✅ Package apply",
                        `${packageName} | no pending changes after package selection`
                    );

                    this.render({ force: true });
                    return;
                }

                const confirmed = await this._confirm(
                    "Apply Package Compendium Policy?",
                    `<p>Apply visibility policy to <strong>${pending.length}</strong> compendium pack(s) in:</p>
                     <p><strong>${this._escape(packageName)}</strong></p>
                     ${hasDirectPackageSelection
                        ? `<p>Current package dropdown selections will be staged automatically before applying.</p>`
                        : `<p>Existing staged child policies will be applied.</p>`
                     }
                     <p>An automatic snapshot will be created first.</p>`,
                    "Apply Package"
                );

                if (!confirmed) {
                    ZFT_CVM.log(
                        "🚫 Package apply",
                        `${packageName} | user cancelled`
                    );
                    this.render({ force: true });
                    return;
                }

                const result = await ZFT_CVM.applyCollections(
                    pending.map(change => change.collection),
                    {
                        snapshot: true,
                        label: `Automatic pre-package-apply snapshot (${packageName})`
                    }
                );

                if (result.failed) {
                    ZFT_CVM.error(
                        "❌ Package apply",
                        `${packageName} | ${result.succeeded}/${result.attempted} succeeded | ${result.failed} failed`,
                        result.failures
                    );
                } else {
                    ZFT_CVM.log(
                        "✅ Package apply",
                        `${packageName} | ${result.succeeded}/${result.attempted} pack(s) applied successfully`
                    );
                }

                this.render({ force: true });
            });
        }

        for (const button of qsa("[data-action='hide-row']")) {
            button.addEventListener("click", async event => {
                const collection = event.currentTarget.closest("tr")?.dataset?.collection;
                if (!collection) return;

                await this._setPolicyForCollections(
                    [collection],
                    (policy, id) => policy[id] = { PLAYER: "NONE", TRUSTED: "NONE" },
                    `${collection} => PLAYER NONE / TRUSTED NONE`
                );
            });
        }

        for (const button of qsa("[data-action='remove-policy']")) {
            button.addEventListener("click", async event => {
                const collection = event.currentTarget.closest("tr")?.dataset?.collection;
                if (!collection) return;

                await this._setPolicyForCollections(
                    [collection],
                    (policy, id) => delete policy[id],
                    `${collection} => policy removed`
                );
            });
        }

        for (const button of qsa("[data-action='apply-row']")) {
            button.addEventListener("click", async event => {
                const collection = event.currentTarget.closest("tr")?.dataset?.collection;
                if (!collection) return;

                const diff = ZFT_CVM.buildEntryDiff(collection);
                if (!diff) {
                    ui.notifications?.info("ZFT: This compendium has no pending change.");
                    return;
                }

                const confirmed = await this._confirm(
                    "Apply Compendium Visibility Change?",
                    `<p>Apply pending PLAYER/TRUSTED visibility policy to:</p>
                     <p><strong>${this._escape(diff.title)}</strong></p>
                     <p>An automatic snapshot will be created first.</p>`,
                    "Apply"
                );

                if (!confirmed) return;

                await ZFT_CVM.applyCollections(
                    [collection],
                    { snapshot: true, label: `Automatic pre-row-apply snapshot (${diff.title})` }
                );

                this.render({ force: true });
            });
        }

        qs("[data-action='hide-selected']")?.addEventListener("click", async () => {
            if (!this.selected.size) return;

            await this._setPolicyForCollections(
                [...this.selected],
                (policy, id) => policy[id] = { PLAYER: "NONE", TRUSTED: "NONE" },
                `${this.selected.size} selected pack(s) => hidden policy`
            );
        });

        qs("[data-action='remove-selected-policy']")?.addEventListener("click", async () => {
            if (!this.selected.size) return;

            await this._setPolicyForCollections(
                [...this.selected],
                (policy, id) => delete policy[id],
                `${this.selected.size} selected pack(s) => policy removed`
            );
        });

        qs("[data-action='apply-selected']")?.addEventListener("click", async () => {
            const pending = [...this.selected]
                .map(collection => ZFT_CVM.buildEntryDiff(collection))
                .filter(Boolean);

            if (!pending.length) {
                ui.notifications?.info("ZFT: None of the selected packs have pending changes.");
                return;
            }

            const confirmed = await this._confirm(
                "Apply Selected Compendium Changes?",
                `<p>Apply pending visibility policy to <strong>${pending.length}</strong> selected compendium pack(s)?</p>
                 <p>An automatic snapshot will be created first.</p>`,
                "Apply Selected"
            );

            if (!confirmed) return;

            await ZFT_CVM.applyCollections(
                pending.map(change => change.collection),
                { snapshot: true, label: "Automatic pre-selected-apply snapshot" }
            );

            this.render({ force: true });
        });

        qs("[data-action='snapshot']")?.addEventListener("click", async () => {
            await ZFT_CVM.createSnapshot("Manual snapshot");
            this.render({ force: true });
        });

        qs("[data-action='dry-run']")?.addEventListener("click", () => {
            const diff = ZFT_CVM.buildDiff();

            console.table(diff.flatMap(change =>
                Object.entries(change.changes).map(([role, levels]) => ({
                    Package: change.packageName,
                    Compendium: change.title,
                    Collection: change.collection,
                    Role: role,
                    From: levels.from,
                    To: levels.to
                }))
            ));

            ZFT_CVM.log("🧪 Dry run", `${diff.length} pack(s) would change`, diff);
            ui.notifications?.info(`ZFT dry run: ${diff.length} pack(s) would change. See console.`);
        });

        qs("[data-action='apply-policy']")?.addEventListener("click", async () => {
            const diff = ZFT_CVM.buildDiff();

            if (!diff.length) {
                ui.notifications?.info("ZFT: No pending changes.");
                return;
            }

            const confirmed = await this._confirm(
                "Apply All Pending Compendium Policies?",
                `<p>This will change PLAYER/TRUSTED visibility for <strong>${diff.length}</strong> compendium pack(s).</p>
                 <p>An automatic snapshot will be created first.</p>`,
                "Apply All Pending"
            );

            if (!confirmed) {
                ZFT_CVM.log("🚫 Apply", "User cancelled");
                return;
            }

            await ZFT_CVM.applyPolicy({ snapshot: true });
            this.render({ force: true });
        });

        qs("[data-action='export-policy']")?.addEventListener("click", () => ZFT_CVM.exportPolicy());

        qs(".zft-import-policy")?.addEventListener("change", async event => {
            const file = event.currentTarget.files?.[0];
            await ZFT_CVM.importPolicy(file);
            event.currentTarget.value = "";
        });

        qs("[data-action='restore-snapshot']")?.addEventListener("click", async () => {
            const snapshotId = qs(".zft-snapshot-select")?.value;
            if (!snapshotId) return;

            const snapshot = ZFT_CVM.getSnapshots().find(candidate => candidate.id === snapshotId);
            if (!snapshot) return;

            const confirmed = await this._confirm(
                "Restore Compendium Visibility Snapshot?",
                `<p>Restore ownership values from:</p>
                 <p><strong>${this._escape(snapshot.label)}</strong><br>${this._escape(snapshot.createdAt)}</p>
                 <p>A new pre-restore snapshot will be created first.</p>`,
                "Restore Snapshot"
            );

            if (!confirmed) return;

            await ZFT_CVM.restoreSnapshot(snapshotId);
            this.render({ force: true });
        });

        ZFT_CVM.log(
            "🖥️ UI",
            `Manager rendered | ${this.viewMode} view | ${ZFT_CVM.getPacks().length} packs | ${ZFT_CVM.buildDiff().length} pending | ${this.selected.size} selected`
        );
    }
}

Hooks.once("init", () => {
    game.settings.register(ZFT_CVM.ID, ZFT_CVM.SETTINGS.POLICY, {
        name: "Visibility Policy",
        scope: "world",
        config: false,
        type: Object,
        default: {}
    });

    game.settings.register(ZFT_CVM.ID, ZFT_CVM.SETTINGS.SNAPSHOTS, {
        name: "Visibility Snapshots",
        scope: "world",
        config: false,
        type: Array,
        default: []
    });

    game.settings.register(ZFT_CVM.ID, ZFT_CVM.SETTINGS.ENFORCE, {
        name: "Enforce Policy on Ready",
        hint: "Automatically correct managed compendium PLAYER/TRUSTED visibility when a GM loads the world.",
        scope: "world",
        config: true,
        type: Boolean,
        default: false
    });

    game.settings.registerMenu(ZFT_CVM.ID, "manager", {
        name: "Compendium Visibility Manager",
        label: "Open Compendium Manager",
        hint: "Open the GM-only compendium visibility policy manager.",
        icon: "fas fa-shield-halved",
        type: ZFTCompendiumVisibilityApp,
        restricted: true
    });

    ZFT_CVM.log("🧩 Init", "Settings and manager registered");
});

Hooks.once("ready", async () => {
    if (!game.user?.isGM) {
        ZFT_CVM.log("👤 Ready", "Non-GM client; manager inactive");
        return;
    }

    ZFT_CVM.log(
        "✅ Ready",
        `${game.packs.size} compendium pack(s) detected | ${Object.keys(ZFT_CVM.getPolicy()).length} managed`
    );

    if (game.settings.get(ZFT_CVM.ID, ZFT_CVM.SETTINGS.ENFORCE)) {
        try {
            await ZFT_CVM.enforcePolicy();
        } catch (error) {
            ZFT_CVM.error("❌ Enforcement failure", error);
            ui.notifications?.error("ZFT compendium policy enforcement failed. Check console.");
        }
    }
});

// Public API for console/macros and future ZFT integrations.
Hooks.once("ready", () => {
    if (!game.user?.isGM) return;

    globalThis.ZFTCompendiumVisibility = {
        open: () => new ZFTCompendiumVisibilityApp().render(true),
        diff: () => ZFT_CVM.buildDiff(),
        snapshot: label => ZFT_CVM.createSnapshot(label),
        apply: options => ZFT_CVM.applyPolicy(options),
        restore: id => ZFT_CVM.restoreSnapshot(id),
        exportPolicy: () => ZFT_CVM.exportPolicy()
    };

    ZFT_CVM.log("🔌 API", "globalThis.ZFTCompendiumVisibility registered");
});
