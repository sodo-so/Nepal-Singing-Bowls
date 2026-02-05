export interface Profile {
  id: string;
  updated_at?: string;
  full_name: string;
  role: 'user' | 'admin' | 'viewer';
  email?: string;
}