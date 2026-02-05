

export interface Testimonial {
  id?: number;
  created_at?: string;
  author_name: string;
  author_location: string;
  content: Record<string, string>;
  rating: number;
}