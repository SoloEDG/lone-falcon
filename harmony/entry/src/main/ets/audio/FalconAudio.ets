import { media } from '@kit.MediaKit';
import { audio } from '@kit.AudioKit';
import { resourceManager } from '@kit.LocalizationKit';

// Only these three fixed effects are callable from the offline game.
// Multiple IDs let a gunshot decay naturally while the next round starts,
// including on releases which interrupt the previous use of the same ID.
class Report {
  ids: number[] = [];
  next: number = 0;

  name: string;
  copies: number;

  constructor(name: string, copies: number) {
    this.name = name;
    this.copies = copies;
  }

  take(): number {
    const id = this.ids[this.next];
    this.next = (this.next + 1) % this.ids.length;
    return id;
  }
}

export class FalconAudio {
  private pool?: media.SoundPool;
  private effects: Report[] = [];
  private decoded: Set<number> = new Set();
  private streams: Set<number> = new Set();
  private generation: number = 0;
  private playEpoch: number = 0;
  private failed: boolean = false;

  async prepare(manager: resourceManager.ResourceManager): Promise<void> {
    this.release();
    const generation = this.generation;
    try {
      const pool = await media.createSoundPool(8, {
        usage: audio.StreamUsage.STREAM_USAGE_GAME,
        rendererFlags: 0
      });
      if (generation !== this.generation) {
        await pool.release();
        return;
      }
      this.pool = pool;
      this.failed = false;
      this.effects = [new Report('report0', 2), new Report('report1', 2), new Report('compact', 4)];
      pool.on('loadComplete', (id: number) => {
        if (this.pool === pool) this.decoded.add(id);
      });
      pool.on('error', () => {
        if (this.pool === pool) this.failed = true;
      });
      for (const entry of this.effects) {
        const path = 'native-audio/' + entry.name + '.wav';
        const fd = await manager.getRawFd(path);
        try {
          for (let i = 0; i < entry.copies; i++) {
            if (this.pool !== pool) return;
            const id = await pool.load(fd.fd, fd.offset, fd.length);
            entry.ids.push(id);
          }
        } finally {
          await manager.closeRawFd(path);
        }
      }
    } catch {
      if (generation === this.generation) this.release();
    }
  }

  ready(): boolean {
    if (!this.pool || this.failed) return false;
    for (const effect of this.effects) {
      if (effect.ids.length !== effect.copies) return false;
      for (const id of effect.ids) {
        if (!this.decoded.has(id)) return false;
      }
    }
    return true;
  }

  play(name: string, gain: number, rate: number): boolean {
    const pool = this.pool;
    if (!pool || !this.ready() || !Number.isFinite(gain) || !Number.isFinite(rate)) return false;
    const effect = this.effects.find((candidate: Report) => candidate.name === name);
    if (!effect) return false;
    const volume = Math.min(0.72, Math.max(0, gain));
    const epoch = this.playEpoch;
    // SoundPool supports only discrete rates. Keep the original recording
    // duration and use the alternating rifle takes for variation.
    pool.play(effect.take(), {
      loop: 0, priority: 1, rate: audio.AudioRendererRate.RENDER_RATE_NORMAL,
      leftVolume: volume, rightVolume: volume
    }).then((stream: number) => {
      if (this.pool !== pool) return;
      if (epoch !== this.playEpoch) {
        pool.stop(stream).catch(() => {});
        return;
      }
      this.streams.add(stream);
      // API 12 has no per-stream completion event. The longest take is
      // 1220 ms and the overhead allows for queued audio at the output.
      setTimeout(() => {
        if (this.pool === pool && epoch === this.playEpoch) this.streams.delete(stream);
      }, 1800);
    }).catch(() => {
      if (this.pool === pool && epoch === this.playEpoch) this.failed = true;
    });
    return true;
  }

  stop(): void {
    this.playEpoch++;
    const pool = this.pool;
    if (pool) {
      this.streams.forEach((id: number) => {
        pool.stop(id).catch(() => {});
      });
    }
    this.streams.clear();
  }

  release(): void {
    this.stop();
    this.generation++;
    const pool = this.pool;
    this.pool = undefined;
    this.decoded.clear();
    this.effects = [];
    if (pool) pool.release().catch(() => {});
  }
}
