// src/data.js -> migrations/0002_content.sql: the content published on the old site, as the starting content
import { writeFileSync } from 'node:fs';
import { content as c } from '../src/data.js';
const q = x => `'${JSON.stringify(x).replaceAll("'", "''")}'`, at = '2026-12-26T00:00:00.000Z', out = [`INSERT INTO settings (id, data) VALUES (1, ${q(c.settings)});`];
const add = (kind, { id, createdAt, ...x }) => out.push(`INSERT INTO records (kind, data, created_at) VALUES ('${kind}', ${q(x)}, '${at}');`);
c.projects.forEach(p => add('projects', { progress: 100, images: [], phase: null, ...p })); c.services.forEach((s, i) => add('services', { icon: 'Home', order: i + 1, ...s }));
c.team.forEach((m, i) => add('team', { socialLinks: {}, order: i + 1, ...m })); c.testimonials.forEach(t => add('testimonials', { avatarUrl: null, featured: true, ...t }));
writeFileSync('migrations/0002_content.sql', out.join('\n') + '\n'); console.log(out.length, 'rows');
