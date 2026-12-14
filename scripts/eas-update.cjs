#!/usr/bin/env node
/* global __dirname */
// Publishes an OTA update (EAS Update) for a build profile of eas.json.
//
// `eas update` doesn't read a build profile's `env`, yet app.config.ts needs those values and
// EXPO_PUBLIC_* ones are inlined into the bundle. This script runs it with the profile's `env`
// and on the profile's `channel`, so the update matches the builds that will receive it.
//
//   node scripts/eas-update.cjs <profile> "<message>" [--platform ios|android|all] [extra eas flags]
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const EAS_CLI = 'eas-cli@19.1.0';

const [profileName, message, ...extraArgs] = process.argv.slice(2);

if (!profileName || !message) {
  console.error('Uso: node scripts/eas-update.cjs <perfil> "<mensaje>" [--platform ios|android|all]');
  process.exit(1);
}

const easJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'eas.json'), 'utf8'));
const profiles = easJson.build ?? {};

// A profile can extend another one; its own keys win, and `env` is merged.
const resolveProfile = (name, seen = new Set()) => {
  const profile = profiles[name];
  if (!profile) {
    throw new Error(`No existe el perfil «${name}» en eas.json.`);
  }
  if (seen.has(name)) {
    throw new Error(`El perfil «${name}» se extiende a sí mismo.`);
  }
  seen.add(name);
  const base = profile.extends ? resolveProfile(profile.extends, seen) : {};
  return { ...base, ...profile, env: { ...base.env, ...profile.env } };
};

const profile = resolveProfile(profileName);

if (!profile.channel) {
  console.error(`El perfil «${profileName}» no tiene "channel" en eas.json.`);
  process.exit(1);
}

const args = ['--yes', EAS_CLI, 'update', '--channel', profile.channel, '--message', message, ...extraArgs];
console.log(`Publicando en el canal «${profile.channel}» con el entorno del perfil «${profileName}».`);

const result = spawnSync('npx', args, {
  stdio: 'inherit',
  env: { ...process.env, ...profile.env },
  shell: process.platform === 'win32',
});

process.exit(result.status ?? 1);
