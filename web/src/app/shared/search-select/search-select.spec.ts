import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { SearchSelect, SelectOption } from './search-select';

@Component({
  imports: [SearchSelect, ReactiveFormsModule],
  template: `<app-search-select [formControl]="control" [options]="options" />`,
})
class Host {
  control = new FormControl<string | null>(null);
  options: SelectOption[] = [
    { value: 'HONDA', label: 'Honda' },
    { value: 'FORD', label: 'Ford' },
    { value: 'HYUNDAI', label: 'Hyundai' },
  ];
}

describe('SearchSelect', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    return { fixture, input };
  }

  it('filters options by what is typed, "starts with" first', async () => {
    const { fixture, input } = await setup();
    input.dispatchEvent(new Event('focus'));
    input.value = 'h';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const labels = [...fixture.nativeElement.querySelectorAll('[role=option] .label')].map((e) => e.textContent);
    expect(labels).toEqual(['Honda', 'Hyundai']);
  });

  it('picks the highlighted option with arrow keys and Enter, and updates the form', async () => {
    const { fixture, input } = await setup();
    input.dispatchEvent(new Event('focus'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();

    expect(fixture.componentInstance.control.value).toBe('FORD');
    expect(input.value).toBe('Ford');
  });
});
