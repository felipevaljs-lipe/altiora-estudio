import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIVACY } from './privacy.config';

@Component({
  selector: 'en-privacy',
  imports: [RouterLink],
  templateUrl: './privacy.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './privacy.css',
})
export class Privacy {
  protected readonly p = PRIVACY;
}
