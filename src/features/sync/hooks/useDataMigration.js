import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { getDefaultTemplate } from '../../../data/defaultTemplate';
import { isDefaultTemplateItem, removeDefaultTemplateItems } from '../defaultTemplateUtils';
import { detectLanguage } from '../../i18n/LanguageContext';

const writeTemplateToDoc = (doc, template) => {
    doc.transact(() => {
        if (template.commands?.length > 0) {
            const yCmds = doc.getArray('all_commands');
            const yMaps = template.commands.map((c) => {
                const yMap = new Y.Map();
                Object.entries(c).forEach(([k, v]) => yMap.set(k, v));
                return yMap;
            });
            yCmds.push(yMaps);
        }

        if (template.customCategories?.length > 0) {
            const yCats = doc.getArray('command_categories');
            const yMaps = template.customCategories.map((c) => {
                const yMap = new Y.Map();
                Object.entries(c).forEach(([k, v]) => yMap.set(k, v));
                return yMap;
            });
            yCats.push(yMaps);
        }

        if (template.inspirations?.length > 0) {
            const yProjs = doc.getArray('all_projects');
            const yMaps = template.inspirations.map((p) => {
                const yMap = new Y.Map();
                const proj = { ...p, stage: p.stage || 'inspiration' };
                Object.entries(proj).forEach(([k, v]) => yMap.set(k, v));
                return yMap;
            });
            yProjs.push(yMaps);
        }
    });
};

const readArrayItems = (yArray) => yArray.toArray().map((item) => (item instanceof Y.Map ? item.toJSON() : item));

// --- Data Migration Hook ---
// V3: Strict deduplication, skip seeding for logged-in users, language-aware guest seed
export const useDataMigration = (doc, isLoggedIn = false, syncStatus = 'disconnected') => {
    const [activeLanguage, setActiveLanguage] = useState(() => detectLanguage());

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const onLanguageChange = (event) => {
            const nextLang = event?.detail || detectLanguage();
            setActiveLanguage((prev) => (prev === nextLang ? prev : nextLang));
        };
        window.addEventListener('flowstudio:language-change', onLanguageChange);
        return () => window.removeEventListener('flowstudio:language-change', onLanguageChange);
    }, []);

    useEffect(() => {
        if (!doc || syncStatus === 'disconnected') return;

        const MIGRATION_KEY = 'flowstudio_migration_v3_completed';

        const migrate = () => {
            try {
                if (localStorage.getItem(MIGRATION_KEY)) {
                    console.info('[Migration] v3 already completed, skipping.');
                    return;
                }
            } catch {
                return;
            }

            console.info('[Migration] Starting v3 migration (Commands & Categories)...');

            doc.transact(() => {
                try {
                    const localCmds = localStorage.getItem('flowstudio_commands');
                    if (localCmds) {
                        const parsed = JSON.parse(localCmds);
                        if (Array.isArray(parsed) && parsed.length > 0) {
                            const yCommands = doc.getArray('all_commands');
                            const existingIds = new Set(yCommands.toJSON().map((c) => c.id));
                            const newCmds = parsed.filter((c) => c.id && !existingIds.has(c.id));
                            if (newCmds.length > 0) {
                                const yMaps = newCmds.map((c) => {
                                    const yMap = new Y.Map();
                                    Object.entries(c).forEach(([k, v]) => yMap.set(k, v));
                                    return yMap;
                                });
                                yCommands.push(yMaps);
                            }
                        }
                    }
                } catch (e) {
                    console.error('[Migration] Failed command migration:', e);
                }

                try {
                    const localCats = localStorage.getItem('flowstudio_categories_custom');
                    if (localCats) {
                        const parsed = JSON.parse(localCats);
                        if (Array.isArray(parsed) && parsed.length > 0) {
                            const yCategories = doc.getArray('command_categories');
                            const existingIds = new Set(yCategories.toJSON().map((c) => c.id));
                            const newCats = parsed.filter((c) => c.id && !existingIds.has(c.id));
                            if (newCats.length > 0) {
                                const yMaps = newCats.map((c) => {
                                    const yMap = new Y.Map();
                                    Object.entries(c).forEach(([k, v]) => yMap.set(k, v));
                                    return yMap;
                                });
                                yCategories.push(yMaps);
                            }
                        }
                    }
                } catch (e) {
                    console.error('[Migration] Failed category migration:', e);
                }
            });

            try {
                localStorage.setItem(MIGRATION_KEY, 'true');
            } catch {
                // Ignore storage errors
            }
            console.info('[Migration] v3 Completed.');
        };

        const seedDefaultTemplateIfEmpty = () => {
            if (isLoggedIn) {
                const removedCount = removeDefaultTemplateItems(doc);
                if (removedCount > 0) {
                    console.info(`[DefaultTemplate] Removed ${removedCount} guest seed items for logged-in user.`);
                }
                return;
            }

            const yCommands = doc.getArray('all_commands');
            const yProjects = doc.getArray('all_projects');
            const projectItems = readArrayItems(yProjects);
            const commandItems = readArrayItems(yCommands);
            const hasData = projectItems.length > 0 || commandItems.length > 0;
            const currentLang = activeLanguage || detectLanguage();

            if (!hasData) {
                console.info(`[DefaultTemplate] Seeding default data (${currentLang}) for new guest user...`);
                writeTemplateToDoc(doc, getDefaultTemplate(currentLang));
                return;
            }

            // If guest has ONLY untouched seed items from another language, swap them cleanly.
            const allItems = [...projectItems, ...commandItems];
            const onlySeedItems = allItems.length > 0 && allItems.every(isDefaultTemplateItem);
            if (!onlySeedItems) return;

            const hasWrongLang = allItems.some((item) => (item?.templateLang || 'zh') !== currentLang);
            if (!hasWrongLang) return;

            console.info(`[DefaultTemplate] Replacing untouched guest seed items with ${currentLang} template...`);
            doc.transact(() => {
                if (yProjects.length > 0) yProjects.delete(0, yProjects.length);
                if (yCommands.length > 0) yCommands.delete(0, yCommands.length);
                writeTemplateToDoc(doc, getDefaultTemplate(currentLang));
            });
        };

        migrate();
        seedDefaultTemplateIfEmpty();
    }, [doc, isLoggedIn, syncStatus, activeLanguage]);
};
