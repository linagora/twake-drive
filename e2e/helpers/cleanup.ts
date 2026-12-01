type Step = () => Promise<unknown>

/** Removes what a spec created. Add the step of a resource before its
 * creation, which can fail halfway: a step finds nothing to do when the
 * resource is missing. A step that fails does not stop the others. */
export class Cleanup {
  private steps: Step[] = []

  add(step: Step): void {
    this.steps.push(step)
  }

  async run(): Promise<void> {
    const steps = this.steps.splice(0).reverse()
    const results = await Promise.allSettled(steps.map(step => step()))
    const errors = results.flatMap(result =>
      result.status === 'rejected' ? [result.reason as unknown] : []
    )
    if (errors.length > 0) throw new AggregateError(errors, 'Cleanup failed')
  }
}
