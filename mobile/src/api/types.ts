import type { components } from './schema';

type S = components['schemas'];

export type UserOut = S['UserOut'];
export type AuthOut = S['AuthOut'];
export type TokenPair = S['TokenPair'];
export type Modality = S['ModalityOut'];
export type ModalityBrief = S['ModalityBrief'];
export type Equipment = S['EquipmentOut'];
export type AthleteProfile = S['AthleteProfileOut'];
export type AthleteProfileIn = S['AthleteProfileIn'];
export type Gym = S['GymOut'];
export type GymBrief = S['GymBrief'];
export type GymCreate = S['GymCreate'];
export type EventOut = S['EventOut'];
export type Occurrence = S['OccurrenceOut'];
export type OccurrenceDetail = S['OccurrenceDetailOut'];
export type MapPin = S['MapPin'];
export type Attendee = S['AttendeeOut'];
export type Attendance = S['AttendanceOut'];
export type MyAttendance = S['MyAttendanceOut'];
export type FavoriteGym = S['FavoriteGymOut'];
export type LatLng = S['LatLng'];
export type TrainingType = Occurrence['training_type'];
export type SkillLevel = Occurrence['level'];
export type PriceType = Occurrence['price_type'];
export type AttendanceStatus = Attendance['status'];
