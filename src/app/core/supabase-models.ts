/** Fecha calendario enviada a Supabase como `YYYY-MM-DD`. */
export type ISODate = `${number}-${number}-${number}`;

/** Fecha y hora UTC enviada a Supabase como ISO 8601. */
export type ISODateTime = string;

export type ProfileRole = 'owner' | 'editor' | 'viewer';

/**
 * Datos públicos de la cuenta. El correo y la contraseña pertenecen a
 * Supabase Auth (`auth.users`) y no deben duplicarse en esta tabla.
 */
export interface AppUser {
  id: string; // UUID de auth.users.id
  display_name: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Persona cuyos entrenamientos y medidas se registran. */
export interface UserProfile {
  id: string;
  owner_user_id: string; // FK a AppUser.id
  display_name: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Acceso opcional de otra cuenta a un perfil. */
export interface ProfileMember {
  profile_id: string;
  user_id: string;
  role: ProfileRole;
  created_at: ISODateTime;
}

/** Una rutina o sesión de entrenamiento realizada en una fecha concreta. */
export interface WorkoutSession {
  id: string;
  profile_id: string;
  performed_at: ISODate;
  title: string;
  notes: string | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Una serie de ejercicios perteneciente a una sesión. */
export interface ExerciseSet {
  id: string;
  session_id: string;
  exercise_name: string;
  set_number: number;
  set_order: number;
  weight_value: number | null;
  weight_unit: string | null;
  weight_basis: string | null;
  reps: number;
  rir: number | null;
  /** Descanso después de esta serie, expresado en segundos. */
  rest_seconds: number | null;
  notes: string | null;
  created_at: ISODateTime;
}

/** Trabajo cardiovascular relacionado con una sesión. */
export interface CardioEntry {
  id: string;
  session_id: string;
  activity: string;
  duration_seconds: number | null;
  distance: number | null;
  distance_unit: string | null;
  speed: number | null;
  speed_unit: string | null;
  incline: number | null;
  notes: string | null;
  created_at: ISODateTime;
}

/** Medidas corporales; todos los valores son opcionales salvo identidad y fecha. */
export interface BodyMeasurement {
  id: string;
  profile_id: string;
  measured_at: ISODate;
  weight_kg: number | null;
  shoulders_cm: number | null;
  chest_cm: number | null;
  flexed_arm_cm: number | null;
  forearm_cm: number | null;
  waist_cm: number | null;
  glutes_cm: number | null;
  thigh_cm: number | null;
  calf_cm: number | null;
  notes: string | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Sesión con sus series, útil para leer o mostrar una rutina completa. */
export interface WorkoutSessionWithSets extends WorkoutSession {
  sets: ExerciseSet[];
  cardio_entries: CardioEntry[];
}

/** Campos que envía el cliente al crear un usuario público. */
export type CreateAppUser = Pick<AppUser, 'id' | 'display_name'>;

/** Campos que envía el cliente al crear el perfil de una persona. */
export type CreateUserProfile = Pick<UserProfile, 'id' | 'owner_user_id' | 'display_name'>;

/** Campos que envía el cliente al crear una rutina/sesión. */
export type CreateWorkoutSession = Pick<
  WorkoutSession,
  'id' | 'profile_id' | 'performed_at' | 'title'
> &
  Partial<Pick<WorkoutSession, 'notes'>>;

/** Campos que envía el cliente al crear una serie. */
export type CreateExerciseSet = Pick<
  ExerciseSet,
  | 'id'
  | 'session_id'
  | 'exercise_name'
  | 'set_number'
  | 'set_order'
  | 'weight_value'
  | 'weight_unit'
  | 'reps'
> &
  Partial<Pick<ExerciseSet, 'weight_basis' | 'rir' | 'rest_seconds' | 'notes'>>;

/** Campos que envía el cliente al crear un registro de medidas. */
export type CreateBodyMeasurement = Pick<BodyMeasurement, 'id' | 'profile_id' | 'measured_at'> &
  Partial<
    Pick<
      BodyMeasurement,
      | 'weight_kg'
      | 'shoulders_cm'
      | 'chest_cm'
      | 'flexed_arm_cm'
      | 'forearm_cm'
      | 'waist_cm'
      | 'glutes_cm'
      | 'thigh_cm'
      | 'calf_cm'
      | 'notes'
    >
  >;
