import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ProjectData } from '../types/studio';
import { audioBufferRegistry } from '../audio/AudioBufferRegistry';
import { uid } from '../utils/music';

interface StoredAudioBuffer {
  id: string;
  projectId: string;
  sampleRate: number;
  length: number;
  numberOfChannels: number;
  channels: Float32Array[];
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
  bpm: number;
  key: string;
  scale: string;
  trackCount: number;
}

interface StudioDbSchema extends DBSchema {
  projects: {
    key: string;
    value: ProjectData;
    indexes: { 'by-updated': number };
  };
  audioBuffers: {
    key: string;
    value: StoredAudioBuffer;
    indexes: { 'by-project': string };
  };
}

const DB_NAME = 'bandlab-studio-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<StudioDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<StudioDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<StudioDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const store = db.createObjectStore('projects', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('audioBuffers')) {
          const store = db.createObjectStore('audioBuffers', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
        }
      },
    });
  }
  return dbPromise;
}

function collectReferencedBufferIds(project: ProjectData): string[] {
  const ids = new Set<string>();
  for (const clip of project.clips) {
    if (clip.audioBufferId) ids.add(clip.audioBufferId);
  }
  for (const track of project.tracks) {
    for (const pad of track.samplerPads) {
      if (pad.audioBufferId) ids.add(pad.audioBufferId);
    }
  }
  return Array.from(ids);
}

export async function saveProject(project: ProjectData): Promise<void> {
  const db = await getDb();
  const payload: ProjectData = {
    ...project,
    updatedAt: Date.now(),
  };

  const referencedIds = collectReferencedBufferIds(payload);
  const tx = db.transaction(['projects', 'audioBuffers'], 'readwrite');
  await tx.objectStore('projects').put(payload);

  const bufStore = tx.objectStore('audioBuffers');
  // Store all referenced AudioBuffers currently loaded in memory
  for (const bufferId of referencedIds) {
    const ab = audioBufferRegistry.get(bufferId);
    if (!ab) continue;
    const channels: Float32Array[] = [];
    for (let ch = 0; ch < ab.numberOfChannels; ch++) {
      channels.push(new Float32Array(ab.getChannelData(ch)));
    }
    await bufStore.put({
      id: bufferId,
      projectId: payload.id,
      sampleRate: ab.sampleRate,
      length: ab.length,
      numberOfChannels: ab.numberOfChannels,
      channels,
    });
  }

  // Remove orphaned buffers belonging to this project
  const existingKeys = await bufStore.index('by-project').getAllKeys(payload.id);
  const refSet = new Set(referencedIds);
  for (const key of existingKeys) {
    if (!refSet.has(key)) {
      await bufStore.delete(key);
    }
  }

  await tx.done;
}

export async function loadProject(
  projectId: string,
  ctx: BaseAudioContext
): Promise<ProjectData | null> {
  const db = await getDb();
  const project = await db.get('projects', projectId);
  if (!project) return null;

  const referencedIds = collectReferencedBufferIds(project);
  for (const bufferId of referencedIds) {
    const stored = await db.get('audioBuffers', bufferId);
    if (!stored) continue;
    const ab = ctx.createBuffer(stored.numberOfChannels, stored.length, stored.sampleRate);
    for (let ch = 0; ch < stored.numberOfChannels; ch++) {
      ab.getChannelData(ch).set(stored.channels[ch]);
    }
    audioBufferRegistry.set(stored.id, ab);
  }

  return project;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('projects', 'by-updated');
  return all
    .reverse()
    .map((p) => ({
      id: p.id,
      name: p.name,
      updatedAt: p.updatedAt,
      bpm: p.bpm,
      key: p.key,
      scale: p.scale,
      trackCount: p.tracks.length,
    }));
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['projects', 'audioBuffers'], 'readwrite');
  await tx.objectStore('projects').delete(projectId);
  const bufStore = tx.objectStore('audioBuffers');
  const keys = await bufStore.index('by-project').getAllKeys(projectId);
  for (const k of keys) {
    await bufStore.delete(k);
  }
  await tx.done;
}

export async function duplicateProject(projectId: string): Promise<ProjectData | null> {
  const db = await getDb();
  const original = await db.get('projects', projectId);
  if (!original) return null;

  const newId = uid('proj');
  const copy: ProjectData = JSON.parse(JSON.stringify(original));
  copy.id = newId;
  copy.name = `${original.name} (Copia)`;
  copy.updatedAt = Date.now();

  const tx = db.transaction(['projects', 'audioBuffers'], 'readwrite');
  await tx.objectStore('projects').put(copy);
  const existing = await tx.objectStore('audioBuffers').index('by-project').getAll(projectId);
  for (const buf of existing) {
    // Keep same buffer ID? Better to clone with new ID so deleting one doesn't wipe the other.
    const newBufId = uid('buf');
    await tx.objectStore('audioBuffers').put({
      ...buf,
      id: newBufId,
      projectId: newId,
    });
    for (const clip of copy.clips) {
      if (clip.audioBufferId === buf.id) clip.audioBufferId = newBufId;
    }
    for (const tr of copy.tracks) {
      for (const pad of tr.samplerPads) {
        if (pad.audioBufferId === buf.id) pad.audioBufferId = newBufId;
      }
    }
  }
  await tx.objectStore('projects').put(copy);
  await tx.done;
  return copy;
}
