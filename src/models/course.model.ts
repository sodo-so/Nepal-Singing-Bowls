export interface Course {
  id?: number;
  created_at?: string;
  title: Record<string, string>;
  description: Record<string, string>;
  instructor: string;
  duration: string;
  price: number;
  image_url?: string;
  thumbnail_url?: string;
}