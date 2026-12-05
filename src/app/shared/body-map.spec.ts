import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BodyMap, BodyMapSelection } from './body-map';

describe('BodyMap', () => {
  it('selects measurement zones from their containing SVG group', async () => {
    await TestBed.configureTestingModule({ imports: [BodyMap] }).compileComponents();
    const fixture = TestBed.createComponent(BodyMap);
    let selected: BodyMapSelection | undefined;
    fixture.componentInstance.muscleSelect.subscribe((value) => (selected = value));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const group = fixture.nativeElement.querySelector('[data-muscle="pecho"]') as SVGGElement;
    expect(group.getAttribute('role')).toBe('button');
    group.querySelector('path')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(selected).toMatchObject({ muscle: 'pecho', measure: 'pecho' });
  });

  it('highlights several workout groups and keeps non-measure groups inactive for input', async () => {
    await TestBed.configureTestingModule({ imports: [BodyMap] }).compileComponents();
    const fixture = TestBed.createComponent(BodyMap);
    fixture.componentRef.setInput('view', 'back');
    fixture.componentRef.setInput('mode', 'workout');
    fixture.componentRef.setInput('highlightedMuscles', ['espalda', 'triceps']);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector('svg') as SVGSVGElement;
    expect(svg.style.getPropertyValue('--reptrx-espalda')).toBe('#38bdf8');
    expect(svg.style.getPropertyValue('--reptrx-triceps')).toBe('#a78bfa');
    expect(fixture.nativeElement.querySelector('[data-muscle="triceps"]').getAttribute('tabindex')).toBeNull();
  });
});
