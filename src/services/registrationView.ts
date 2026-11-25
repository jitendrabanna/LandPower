/** Ephemeral only: never persisted into a business request or terminal result. */
export class RegistrationViewGeneration {
  private generation = 0;
  private pending = new Set<AbortController>();

  capture() {
    const generation = this.generation, controller = new AbortController();
    this.pending.add(controller);
    return {
      controller, signal: controller.signal,
      current: () => generation === this.generation && !controller.signal.aborted,
      finish: () => { this.pending.delete(controller); },
    };
  }

  /** Every leave/switch advances the lifetime, even when the next case has the same ID. */
  invalidate() {
    this.generation++;
    for (const controller of this.pending) controller.abort();
    this.pending.clear();
  }
}
