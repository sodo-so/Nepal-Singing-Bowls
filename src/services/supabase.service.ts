import { Injectable, signal, computed, inject, PLATFORM_ID, WritableSignal, Signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
// FIX: The types `AuthError`, `Session`, `User`, and `RealtimeChannel` are not available in the user's version of `@supabase/supabase-js`.
import { createClient, type SupabaseClient, type PostgrestError } from '@supabase/supabase-js';
import imageCompression from 'browser-image-compression';
import { Product } from '../models/product.model';
import { Course } from '../models/course.model';
import { Testimonial } from '../models/testimonial.model';
import { Profile } from '../models/profile.model';
import { CartItem } from '../models/cart-item.model';
import { Order } from '../models/order.model';
import { UserMessage } from '../models/user-message.model';

type SubscribableTables = 'products' | 'courses' | 'testimonials' | 'orders' | 'order_items' | 'site_content' | 'profiles' | 'user_messages';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private supabase: SupabaseClient;
  // TODO: Replace with your Supabase project URL
  private supabaseUrl = 'YOUR_SUPABASE_URL';
  // TODO: Replace with your Supabase anon/public key
  private supabaseKey = 'YOUR_SUPABASE_ANON_KEY';
  private platformId = inject(PLATFORM_ID);
  
  private resolveAuthReady: () => void = () => {};
  public readonly authReady: Promise<void>;

  // FIX: Use `any` type for session as `Session` type is not available.
  session = signal<any | null>(null);
  user = computed(() => this.session()?.user ?? null);
  profile = signal<Profile | null>(null);
  isAdmin = computed(() => this.profile()?.role === 'admin');
  isViewer = computed(() => this.profile()?.role === 'viewer');
  canViewAdminPanel = computed(() => this.profile()?.role === 'admin' || this.profile()?.role === 'viewer');
  unreadMessageCount = signal(0);
  siteContent = signal<Record<string, any>>({});
  // FIX: Use `any` type for `messageChangesChannel` as `RealtimeChannel` is not available.
  private messageChangesChannel: any | null = null;
  private siteContentChangesChannel: any | null = null;


  constructor() {
    this.authReady = new Promise(resolve => {
      this.resolveAuthReady = resolve;
    });

    this.supabase = createClient(this.supabaseUrl, this.supabaseKey, {
      auth: {
        persistSession: true,
      },
    });
    
    this.initializeSiteContent();
    this.siteContentChangesChannel = this.subscribeToTableChanges(['site_content'], (payload) => {
        if (payload.new) {
            this.siteContent.update(current => ({...current, [payload.new.key]: payload.new}));
        }
    });

    this.initializeAuth();
  }
  
  private async initializeAuth() {
    // Get the initial session from storage
    const { data: { session } } = await this.supabase.auth.getSession();
    
    // Handle the initial state
    await this.handleSessionChange(session);
    this.resolveAuthReady();

    // Listen for all subsequent auth changes
    this.supabase.auth.onAuthStateChange(async (_event, session) => {
      // The session object can be the same object instance but with different properties.
      // A simple `session !== this.session()` check might fail.
      // Comparing access tokens is a more reliable way to detect a change.
      const currentSession = this.session();
      if (session?.access_token !== currentSession?.access_token) {
        await this.handleSessionChange(session);
      }
    });
  }

  // FIX: Use `any` type for session as `Session` type is not available.
  private async handleSessionChange(session: any | null) {
    if (this.messageChangesChannel) {
      this.unsubscribeFromChannel(this.messageChangesChannel);
      this.messageChangesChannel = null;
    }

    this.session.set(session);

    if (session?.user) {
      await this.getProfile(session.user.id);
      
      if (this.profile()) {
        await this.fetchUnreadMessageCount();

        this.messageChangesChannel = this.supabase
          .channel(`user-messages-${session.user.id}`)
          .on(
            'postgres_changes',
            { 
              event: 'INSERT', 
              schema: 'public', 
              table: 'user_messages', 
              filter: `user_id=eq.${session.user.id}` 
            },
            () => this.fetchUnreadMessageCount()
          )
          .subscribe();
      } else {
        // This can happen if the user exists in auth.users but not in public.profiles.
        // It's a broken state, so signing out is the safest way to recover.
        console.warn('User session found, but failed to fetch profile. Forcing sign-out to clear invalid state.');
        await this.signOut();
      }
    } else {
      // User is logged out
      this.profile.set(null);
      this.unreadMessageCount.set(0);
    }
  }

  // Private helper to fetch a profile
  private async fetchProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await this.supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle<Profile>();

    if (error) {
      console.error('Error fetching profile:', error.message);
      return null;
    }
    return data;
  }

  // Profile
  async getProfile(userId: string) {
    const profile = await this.fetchProfile(userId);
    this.profile.set(profile);
  }


  // Data fetching methods
  async getProducts(page: number, pageSize: number): Promise<{ data: Product[] | null; error: PostgrestError | null; count: number | null }> {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    return this.supabase.from('products').select('id, created_at, name, description, note, diameter, price, image_url, thumbnail_url, category', { count: 'exact' }).range(from, to).order('created_at', { ascending: false });
  }

  async getCourses(page: number, pageSize: number): Promise<{ data: Course[] | null; error: PostgrestError | null; count: number | null }> {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    return this.supabase.from('courses').select('id, created_at, title, description, instructor, duration, price, image_url, thumbnail_url', { count: 'exact' }).range(from, to).order('created_at', { ascending: false });
  }

  async getTestimonials(page: number, pageSize: number): Promise<{ data: Testimonial[] | null; error: PostgrestError | null; count: number | null }> {
     const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    return this.supabase.from('testimonials').select('id, created_at, author_name, author_location, content, rating', { count: 'exact' }).range(from, to).order('created_at', { ascending: false });
  }

  // Data mutation methods (Admin only)
  async insertProduct(product: Omit<Product, 'id' | 'created_at'>) {
    return this.supabase.from('products').insert([product]).select();
  }
  async updateProduct(id: number, updates: Partial<Product>) {
    return this.supabase.from('products').update(updates).eq('id', id).select();
  }
  async deleteProduct(id: number) {
    return this.supabase.from('products').delete().eq('id', id);
  }
  async deleteProducts(ids: number[]) {
    return this.supabase.from('products').delete().in('id', ids);
  }

  async insertCourse(course: Omit<Course, 'id' | 'created_at'>) {
    return this.supabase.from('courses').insert([course]).select();
  }
  async updateCourse(id: number, updates: Partial<Course>) {
    return this.supabase.from('courses').update(updates).eq('id', id).select();
  }
  async deleteCourse(id: number) {
    return this.supabase.from('courses').delete().eq('id', id);
  }
  async deleteCourses(ids: number[]) {
    return this.supabase.from('courses').delete().in('id', ids);
  }
  
  async insertTestimonial(testimonial: Omit<Testimonial, 'id' | 'created_at'>) {
    return this.supabase.from('testimonials').insert([testimonial]).select();
  }
  async updateTestimonial(id: number, updates: Partial<Testimonial>) {
    return this.supabase.from('testimonials').update(updates).eq('id', id).select();
  }
  async deleteTestimonial(id: number) {
    return this.supabase.from('testimonials').delete().eq('id', id);
  }
  async deleteTestimonials(ids: number[]) {
    return this.supabase.from('testimonials').delete().in('id', ids);
  }

  // Site Content Methods
  async initializeSiteContent() {
    const { data, error } = await this.supabase.from('site_content').select('*');
    if (error) {
      console.error('Error fetching site content:', error.message, error);
    } else {
      const contentMap = (data || []).reduce((acc, item) => {
        acc[item.key] = item;
        return acc;
      }, {} as Record<string, any>);
      this.siteContent.set(contentMap);
    }
  }

  async updateSiteContent(key: string, updates: { content?: any; description?: string }) {
    return this.supabase.from('site_content').update(updates).eq('key', key).select();
  }
  
  // Order Methods
  async createOrder(
    userId: string,
    total: number,
    shippingInfo: any,
    items: CartItem[]
  ): Promise<{ error: any | null }> {
    const { data: newOrder, error: orderError } = await this.supabase
      .from('orders')
      .insert({ user_id: userId, total, shipping_info: shippingInfo })
      .select()
      .single();

    if (orderError) {
      console.error('Error creating order:', orderError.message, orderError);
      return { error: orderError };
    }

    const orderItems = items.map(item => ({
      order_id: newOrder.id,
      product_id: item.product.id,
      quantity: item.quantity,
      price: item.product.price,
    }));

    const { error: itemsError } = await this.supabase.from('order_items').insert(orderItems);

    if (itemsError) {
      console.error('Error inserting order items:', itemsError.message, itemsError);
      await this.supabase.from('orders').delete().eq('id', newOrder.id);
      return { error: itemsError };
    }

    return { error: null };
  }
  
  async getOrdersForUser(): Promise<{ data: Order[] | null; error: PostgrestError | null }> {
    const user = this.user();
    if (!user) {
        return { data: [], error: null };
    }
    return this.supabase
        .from('orders')
        .select('*, order_items(*, products(*))')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
  }

  async getAllOrders(page: number, pageSize: number): Promise<{ data: Order[] | null; error: PostgrestError | null; count: number | null }> {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    
    const { data: ordersData, error: ordersError, count } = await this.supabase
      .from('orders')
      .select('*, order_items(*, products(*))', { count: 'exact' })
      .range(from, to)
      .order('created_at', { ascending: false });

    if (ordersError) {
      return { data: null, error: ordersError, count: null };
    }
    if (!ordersData) {
      return { data: [], error: null, count: 0 };
    }

    const orders: Omit<Order, 'profiles'>[] = ordersData as any;
    
    const userIds = [...new Set(orders.map(o => o.user_id).filter(id => id))];
    if (userIds.length === 0) {
      const ordersWithProfiles: Order[] = orders.map(o => ({ ...o, profiles: null }));
      return { data: ordersWithProfiles, error: null, count };
    }

    const { data: profilesData, error: profilesError } = await this.supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', userIds);

    if (profilesError) {
      console.error("Error fetching profiles for orders:", profilesError.message, profilesError);
      const ordersWithNullProfiles: Order[] = orders.map(o => ({ ...o, profiles: null }));
      return { data: ordersWithNullProfiles, error: null, count };
    }
    
    const profilesMap = (profilesData || []).reduce((acc, p) => {
      if (p.id && p.full_name) {
        acc.set(p.id, { full_name: p.full_name });
      }
      return acc;
    }, new Map<string, Pick<Profile, 'full_name'>>());

    const ordersWithProfiles: Order[] = orders.map(order => ({
      ...order,
      profiles: profilesMap.get(order.user_id) || null
    }));

    return { data: ordersWithProfiles, error: null, count };
  }

  async updateOrderStatus(orderId: number, status: string): Promise<{ error: PostgrestError | null }> {
    return this.supabase.from('orders').update({ status }).eq('id', orderId);
  }

  async deleteOrder(orderId: number): Promise<{ error: PostgrestError | null }> {
    return this.supabase.from('orders').delete().eq('id', orderId);
  }

  // Message Methods
  async sendMessageToUser(userId: string, orderId: number | null, content: string): Promise<{ error: PostgrestError | null }> {
    return this.supabase.from('user_messages').insert({ user_id: userId, order_id: orderId, content });
  }

  async getMessagesForOrder(orderId: number): Promise<{ data: UserMessage[] | null; error: PostgrestError | null }> {
    return this.supabase
      .from('user_messages')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false });
  }
  
  async getMessagesForUser(userId: string): Promise<{ data: UserMessage[] | null; error: PostgrestError | null }> {
    return this.supabase
      .from('user_messages')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
  }

  async getUserMessages(): Promise<{ data: UserMessage[] | null; error: PostgrestError | null }> {
    const user = this.user();
    if (!user) {
      return { data: [], error: null };
    }
    return this.supabase
      .from('user_messages')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
  }

  async fetchUnreadMessageCount() {
    const user = this.user();
    if (!user) {
      this.unreadMessageCount.set(0);
      return;
    }
    const { count, error } = await this.supabase
      .from('user_messages')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('is_read', false);
    
    if (error) {
      console.error('Error fetching unread message count:', error.message, error);
      this.unreadMessageCount.set(0);
    } else {
      this.unreadMessageCount.set(count || 0);
    }
  }

  async markMessagesAsRead(messageIds: number[]): Promise<void> {
    const { error } = await this.supabase
      .from('user_messages')
      .update({ is_read: true })
      .in('id', messageIds);

    if (error) {
      console.error('Error marking messages as read:', error.message, error);
    } else {
      await this.fetchUnreadMessageCount();
    }
  }

  // Auth methods
  async signUp(credentials: { email: string; password: string, fullName: string }): Promise<{ user: any | null; error: any | null }> {
    const { email, password, fullName } = credentials;
    const { data, error } = await this.supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName
        }
      }
    });
    return { user: data.user, error };
  }

  async signInWithPassword(email: string, password: string): Promise<{ session: any | null; error: any | null; profile: Profile | null }> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    
    if (data.session?.user) {
      const profile = await this.fetchProfile(data.session.user.id);
      if (profile) {
        this.profile.set(profile);
      }
      return { session: data.session, error, profile };
    }
    
    return { session: data.session, error, profile: null };
  }

  async signInWithGoogle(): Promise<{ session: any | null; error: any | null }> {
    const { data, error } = await this.supabase.auth.signInWithOAuth({
      provider: 'google',
    });
    return { session: null, error };
  }

  async signOut(): Promise<void> {
    const { error } = await this.supabase.auth.signOut();
    if (error) {
      console.error('Supabase server signOut failed:', error.message);
      // Re-throw the error so the UI layer can handle it if needed.
      throw error;
    }
    // onAuthStateChange will now correctly handle clearing the local state,
    // making it the single source of truth and preventing race conditions.
  }

  async checkAdminExists(): Promise<boolean> {
    const { data, error } = await this.supabase.rpc('admin_exists');
    if (error) {
      console.error('Error checking for admin user:', error.message, error);
      throw error;
    }
    return data as boolean;
  }

  async promoteToAdmin(userId: string): Promise<{ data: string | null; error: PostgrestError | null }> {
    const { data, error } = await this.supabase.rpc('promote_first_user_to_admin', {
      user_id_to_promote: userId,
    });
    return { data, error };
  }

  async getAllProfiles(): Promise<{ data: Profile[] | null; error: PostgrestError | null }> {
    return this.supabase.rpc('get_all_profiles_with_email');
  }
  
  async updateUserRole(userId: string, role: Profile['role']): Promise<{ data: string | null; error: PostgrestError | null }> {
    return this.supabase.rpc('set_user_role', { user_id_to_change: userId, new_role: role });
  }

  // Realtime methods
  subscribeToTableChanges(
    tables: SubscribableTables[],
    callback: (payload: any) => void
  ): any {
    const channelName = `table-changes:${tables.join('-')}:${Math.random()}`;
    const channel = this.supabase.channel(channelName);
    
    for (const table of tables) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        callback
      );
    }
      
    channel.subscribe();
    return channel;
  }

  unsubscribeFromChannel(channel: any) {
    this.supabase.removeChannel(channel);
  }
  
  getRealtimeListUpdater<T extends { id?: number }>(
    listSignal: WritableSignal<T[]>,
    countSignal: WritableSignal<number>,
    pageSignal: Signal<number>
  ): (payload: any) => void {
    return (payload: any) => {
      switch (payload.eventType) {
        case 'INSERT':
          if (!listSignal().some(item => item.id === payload.new.id)) {
            if (pageSignal() === 1) {
              listSignal.update(current => [payload.new, ...current]);
            }
            countSignal.update(c => c + 1);
          }
          break;
        case 'UPDATE':
          listSignal.update(current =>
            current.map(item => (item.id === payload.new.id ? payload.new : item))
          );
          break;
        case 'DELETE':
          if (listSignal().some(item => item.id === payload.old.id)) {
            listSignal.update(current =>
              current.filter(item => item.id !== payload.old.id)
            );
            countSignal.update(c => c - 1);
          }
          break;
      }
    };
  }
  
  getPublicRealtimeListUpdater<T extends { id?: number }>(
    listSignal: WritableSignal<T[]>
  ): (payload: any) => void {
    return (payload: any) => {
      switch (payload.eventType) {
        case 'INSERT':
          if (!listSignal().some(item => item.id === payload.new.id)) {
            listSignal.update(current => [...current, payload.new as T]);
          }
          break;
        case 'UPDATE':
          listSignal.update(current => 
            current.map(item => item.id === payload.new.id ? payload.new as T : item)
          );
          break;
        case 'DELETE':
          listSignal.update(current => 
            current.filter(item => item.id !== payload.old.id)
          );
          break;
      }
    };
  }

  // Image Upload with Thumbnail Generation
  async uploadImageAssetWithThumbnail(file: File): Promise<{ data: { publicUrl: string, thumbnailUrl: string } | null, error: Error | null }> {
    try {
        // 1. Compress image for thumbnail
        const thumbOptions = {
            maxSizeMB: 0.2,
            maxWidthOrHeight: 256,
            useWebWorker: true,
        };
        const thumbnailFile = await imageCompression(file, thumbOptions);
        
        // 2. Generate unique and trackable filenames
        const fileExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
        const originalBaseName = file.name.substring(0, file.name.lastIndexOf('.')).replace(/[^a-zA-Z0-9]/g, '_');
        const uniqueId = `${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
        
        const baseName = `${originalBaseName}_${uniqueId}`;
        const originalFileName = `${baseName}.${fileExt}`;
        const thumbFileName = `${baseName}_thumb.${fileExt}`;

        // 3. Upload original and thumbnail in parallel
        const [originalUpload, thumbUpload] = await Promise.all([
            this.supabase.storage.from('asset_images').upload(originalFileName, file),
            this.supabase.storage.from('asset_images').upload(thumbFileName, thumbnailFile)
        ]);

        if (originalUpload.error) throw originalUpload.error;
        if (thumbUpload.error) throw thumbUpload.error;

        // 4. Get public URLs
        const { data: { publicUrl } } = this.supabase.storage.from('asset_images').getPublicUrl(originalFileName);
        const { data: { publicUrl: thumbnailUrl } } = this.supabase.storage.from('asset_images').getPublicUrl(thumbFileName);

        return { data: { publicUrl, thumbnailUrl }, error: null };
    } catch (error: any) {
        console.error('Error during image/thumbnail upload:', error.message, error);
        return { data: null, error };
    }
  }

  async createThumbnailForExistingImage(imageUrl: string): Promise<{ data: { thumbnailUrl: string } | null, error: Error | null }> {
    try {
      if (typeof imageUrl !== 'string' || !imageUrl.trim()) {
        throw new Error(`Invalid image URL provided: not a valid string.`);
      }

      // Add validation to prevent fetch from throwing on an invalid URL string.
      try {
        new URL(imageUrl);
      } catch (_) {
        // This will be caught by the outer try/catch and reported back to the component.
        throw new Error(`Invalid image URL provided: ${imageUrl}`);
      }

      const response = await fetch(imageUrl);
      if (!response.ok) throw new Error('Failed to fetch existing image');
      const blob = await response.blob();
      
      const originalFilename = imageUrl.substring(imageUrl.lastIndexOf('/') + 1);
      const file = new File([blob], originalFilename, { type: blob.type });

      const thumbOptions = {
        maxSizeMB: 0.2,
        maxWidthOrHeight: 256,
        useWebWorker: true,
      };
      const thumbnailFile = await imageCompression(file, thumbOptions);

      // Create a trackable and unique name for the thumbnail
      const fileExt = originalFilename.split('.').pop()?.toLowerCase() || 'jpg';
      const baseName = originalFilename.substring(0, originalFilename.lastIndexOf('.'));
      const uniqueId = `${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      const thumbFileName = `${baseName}_thumb_${uniqueId}.${fileExt}`;
      
      const { error: thumbError } = await this.supabase.storage.from('asset_images').upload(thumbFileName, thumbnailFile);
      if (thumbError) throw thumbError;

      const { data: { publicUrl: thumbnailUrl } } = this.supabase.storage.from('asset_images').getPublicUrl(thumbFileName);
      
      return { data: { thumbnailUrl }, error: null };
    } catch (error: unknown) {
      // Improved TypeScript safety
      let typedError: Error;
      if (error instanceof Error) {
        typedError = error;
      } else {
        typedError = new Error(String(error));
      }
      console.error('Error creating thumbnail for existing image:', typedError.message, typedError);
      return { data: null, error: typedError };
    }
  }

  // Data Import/Export
  async exportAllData(): Promise<any> {
    const [products, courses, testimonials, site_content, profiles, orders, order_items, user_messages] = await Promise.all([
      this.supabase.from('products').select('*').order('id'),
      this.supabase.from('courses').select('*').order('id'),
      this.supabase.from('testimonials').select('*').order('id'),
      this.supabase.from('site_content').select('*').order('key'),
      this.supabase.from('profiles').select('*').order('id'),
      this.supabase.from('orders').select('*').order('id'),
      this.supabase.from('order_items').select('*').order('id'),
      this.supabase.from('user_messages').select('*').order('id'),
    ]);
    
    if (products.error) throw products.error;
    if (courses.error) throw courses.error;
    if (testimonials.error) throw testimonials.error;
    if (site_content.error) throw site_content.error;
    if (profiles.error) throw profiles.error;
    if (orders.error) throw orders.error;
    if (order_items.error) throw order_items.error;
    if (user_messages.error) throw user_messages.error;

    return {
      products: products.data,
      courses: courses.data,
      testimonials: testimonials.data,
      site_content: site_content.data,
      profiles: profiles.data,
      orders: orders.data,
      order_items: order_items.data,
      user_messages: user_messages.data,
    };
  }

  async importDatabaseBackup(jsonString: string): Promise<{ data: string | null; error: any | null }> {
    // This function now acts as a wrapper for the secure RPC call.
    // The complex logic of deletion, user mapping, and insertion is handled
    // by the `import_database_backup` function in PostgreSQL, which runs with
    // elevated privileges (`SECURITY DEFINER`) to bypass row-level security.
    // This is the correct and secure pattern for this kind of administrative task,
    // resolving the "violates row-level security policy" error.

    // The component's try/catch will handle JSON parsing errors.
    const data = JSON.parse(jsonString);
    
    // Call the RPC function on the backend.
    return this.supabase.rpc('import_database_backup', { import_data: data });
  }
}
