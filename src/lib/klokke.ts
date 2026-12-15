// Lyden fra timeren: tre korte bip lavet med Web Audio, så der ikke skal
// hentes en lydfil. Bippene planlægges på lydens eget ur, når man trykker
// Start. Så kommer de til tiden, selv om fanen ligger i baggrunden, hvor
// browseren kører JavaScript-timere sjældnere.
//
// Browsere spiller kun lyd, efter man har trykket på siden. Derfor skal
// vaagn() kaldes fra et tryk, før der kan planlægges lyd.

type LydKontekst = typeof AudioContext;

export class Klokke {
  private ctx: AudioContext | null = null;
  private planlagte: OscillatorNode[] = [];

  /** Starter lyden. Skal kaldes fra et tryk eller et tastetryk. */
  vaagn(): void {
    try {
      if (!this.ctx) {
        const Kontekst: LydKontekst | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: LydKontekst }).webkitAudioContext;
        if (!Kontekst) return;
        this.ctx = new Kontekst();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  /** Om browseren vil spille lyd lige nu */
  get vaagen(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Planlægger bip om så mange millisekunder. Tidligere planlagte bip fjernes. */
  planlaeg(forsinkelser: readonly number[]): void {
    this.annuller();
    const ctx = this.ctx;
    if (!ctx) return;
    for (const ms of forsinkelser) this.bip(ctx, ctx.currentTime + ms / 1000);
  }

  annuller(): void {
    for (const oscillator of this.planlagte) {
      try {
        oscillator.stop();
        oscillator.disconnect();
      } catch {
        // Bippet er allerede spillet
      }
    }
    this.planlagte = [];
  }

  /** Spiller bippene med det samme, så man kan høre, hvordan de lyder */
  proev(): void {
    this.vaagn();
    if (this.ctx) this.bip(this.ctx, this.ctx.currentTime + 0.05);
  }

  private bip(ctx: AudioContext, tid: number): void {
    for (let i = 0; i < 3; i += 1) {
      const start = tid + i * 0.3;
      const oscillator = ctx.createOscillator();
      const styrke = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = 880;
      styrke.gain.setValueAtTime(0, start);
      styrke.gain.linearRampToValueAtTime(0.25, start + 0.02);
      styrke.gain.linearRampToValueAtTime(0, start + 0.2);
      oscillator.connect(styrke).connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.22);
      this.planlagte.push(oscillator);
    }
  }
}
