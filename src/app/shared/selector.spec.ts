import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Selector } from './selector';

describe('Selector de perfiles', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Selector);
    fixture.componentRef.setInput('id', 'test-profile');
    fixture.componentRef.setInput('label', 'Perfil');
    fixture.componentRef.setInput('options', [
      { value: 'a', label: 'Ana', badge: 'A' },
      { value: 'b', label: 'Bruno', badge: 'B' },
    ]);
    fixture.componentRef.setInput('value', 'a');
    await fixture.whenStable();
    return fixture;
  }
  it('permite abrir, recorrer y seleccionar con teclado', async () => {
    const f = await setup();
    const changed = vi.fn();
    f.componentInstance.valueChange.subscribe(changed);
    const trigger = f.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await f.whenStable();
    const list = f.nativeElement.querySelector('[role=listbox]') as HTMLElement;
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(list);
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await f.whenStable();
    expect(list.getAttribute('aria-activedescendant')).toBe('test-profile-option-1');
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await f.whenStable();
    expect(changed).toHaveBeenCalledWith('b');
    expect(f.nativeElement.querySelector('[role=listbox]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
  it('Escape cancela sin cambiar el perfil; un toque selecciona', async () => {
    const f = await setup();
    const changed = vi.fn();
    f.componentInstance.valueChange.subscribe(changed);
    const trigger = f.nativeElement.querySelector('button');
    trigger.click();
    await f.whenStable();
    f.nativeElement
      .querySelector('[role=listbox]')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await f.whenStable();
    expect(changed).not.toHaveBeenCalled();
    trigger.click();
    await f.whenStable();
    f.nativeElement.querySelectorAll('[role=option]')[1].click();
    await f.whenStable();
    expect(changed).toHaveBeenCalledWith('b');
  });
  it('cierra al interactuar fuera y deshabilita un perfil vacío', async () => {
    const f = await setup();
    f.nativeElement.querySelector('button').click();
    await f.whenStable();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await f.whenStable();
    expect(f.componentInstance.open()).toBe(false);
    f.componentRef.setInput('options', []);
    await f.whenStable();
    expect(f.nativeElement.querySelector('button').disabled).toBe(true);
    expect(f.nativeElement.textContent).toContain('Sin perfiles');
  });
  it('ofrece acceso a la cuenta del perfil seleccionado', async () => {
    const f = await setup();
    const requested = vi.fn();
    f.componentInstance.accountRequested.subscribe(requested);
    f.nativeElement.querySelector('button').click();
    await f.whenStable();

    const account = f.nativeElement.querySelector('.selector-account') as HTMLButtonElement;
    expect(account.textContent).toContain('Ir a cuenta');
    account.click();

    expect(requested).toHaveBeenCalledOnce();
    expect(f.componentInstance.open()).toBe(false);
  });
});
