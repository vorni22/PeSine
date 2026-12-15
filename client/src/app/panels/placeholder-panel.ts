import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';

@Component({
  selector: 'app-placeholder-panel',
  template: `<h2>{{ title() }}</h2><p>În lucru.</p>`,
})
export class PlaceholderPanel {
  protected readonly title = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['title'] as string)));
}
