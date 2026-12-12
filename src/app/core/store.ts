import { computed, Injectable, signal } from '@angular/core';
import { Dataset, emptyData, mergeData, parseImport, Profile, Revision } from './data';
@Injectable({ providedIn: 'root' })
export class Store {
  private readonly profileStorageKey = 'reptrx-selected-profile';
  readonly error = signal('');
  readonly mode = signal<'demo' | 'personal' | 'supabase'>('supabase');
  readonly personal = signal<Dataset>(emptyData());
  readonly supabase = signal<Dataset>(emptyData());
  readonly revisions = signal<Revision[]>([]);
  readonly profileId = signal('');
  readonly data = computed(() => this.supabase());
  readonly profile = computed<Profile | undefined>(
    () => this.data().profiles.find((p) => p.id === this.profileId()) ?? this.data().profiles[0],
  );
  readonly measurements = computed(() =>
    this.data()
      .measurements.filter((m) => m.profile_id === this.profile()?.id)
      .sort((a, b) => b.measured_at.localeCompare(a.measured_at)),
  );
  readonly workouts = computed(() =>
    this.data()
      .workouts.filter((w) => w.profile_id === this.profile()?.id)
      .sort((a, b) => b.performed_at.localeCompare(a.performed_at)),
  );
  constructor() {
    try {
      this.profileId.set(localStorage.getItem(this.profileStorageKey) ?? '');
    } catch {
      // La app sigue funcionando si el navegador bloquea el almacenamiento local.
    }
  }
  setSupabaseData(data: Dataset) {
    this.supabase.set(data);
    this.mode.set('supabase');
    if (!data.profiles.some((profile) => profile.id === this.profileId())) {
      const preferred = data.profiles.find((profile) =>
        profile.display_name.toLocaleLowerCase('es').includes('sebas'),
      );
      this.selectProfile(preferred?.id ?? data.profiles[0]?.id ?? '');
    }
  }
  selectProfile(profileId: string) {
    this.profileId.set(profileId);
    if (!profileId) return;
    try {
      localStorage.setItem(this.profileStorageKey, profileId);
    } catch {
      // La selección permanece activa durante esta sesión aunque no se pueda persistir.
    }
  }
  preview(data: Dataset) {
    return mergeData(this.personal(), data);
  }
  save(data: Dataset) {
    const result = this.preview(data);
    const revisions = [
      ...new Map(
        [...this.revisions(), ...(data.revisions ?? []), ...result.revisions].map((r) => [
          JSON.stringify(r),
          r,
        ]),
      ).values(),
    ];
    try {
      localStorage.setItem('reptrx-v1', JSON.stringify({ data: result.data, revisions }));
    } catch {
      throw new Error(
        'No se pudo guardar en este navegador. Libera espacio o permite almacenamiento.',
      );
    }
    this.personal.set(result.data);
    this.revisions.set(revisions);
    this.mode.set('personal');
    this.error.set('');
    this.profileId.set(data.profiles[0].id);
    return result;
  }
  download() {
    const blob = new Blob(
      [
        JSON.stringify(
          { ...this.data(), revisions: this.mode() === 'personal' ? this.revisions() : [] },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reptrx-${this.mode()}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
