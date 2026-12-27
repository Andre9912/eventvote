/* EventVote auth service. UI can call these methods after replacing demo login. */
'use strict';
window.EV_AUTH = {
  async register(email, password, displayName) {
    await window.EV_SUPABASE_READY;
    if (!window.EV_SUPABASE) throw new Error('Supabase не загрузился');
    const { data, error } = await window.EV_SUPABASE.auth.signUp({
      email: String(email).trim(),
      password,
      options: { data: { display_name: String(displayName || '').trim() } }
    });
    if (error) throw error;
    if (data.user && !data.session) return data;
    if (data.user && data.session) {
      const { error: profileError } = await window.EV_SUPABASE.from('profiles').upsert({
        id: data.user.id,
        display_name: String(displayName || '').trim() || 'Пользователь'
      }, { onConflict: 'id' });
      if (profileError) throw profileError;
    }
    return data;
  },
  async login(email, password) {
    await window.EV_SUPABASE_READY;
    if (!window.EV_SUPABASE) throw new Error('Supabase не загрузился');
    const { data, error } = await window.EV_SUPABASE.auth.signInWithPassword({
      email: String(email).trim(),
      password
    });
    if (error) throw error;
    return data;
  },
  async logout() {
    await window.EV_SUPABASE_READY;
    if (!window.EV_SUPABASE) throw new Error('Supabase не загрузился');
    const { error } = await window.EV_SUPABASE.auth.signOut();
    if (error) throw error;
  },
  async session() {
    await window.EV_SUPABASE_READY;
    if (!window.EV_SUPABASE) return null;
    const { data, error } = await window.EV_SUPABASE.auth.getSession();
    if (error) throw error;
    return data.session;
  },
  async profile() {
    const session = await this.session();
    if (!session) return null;
    const { data, error } = await window.EV_SUPABASE.from('profiles')
      .select('id, username, display_name, avatar_url, bio')
      .eq('id', session.user.id)
      .maybeSingle();
    if (error) throw error;
    return data;
  },
  async updateProfile(fields) {
    const session = await this.session();
    if (!session) throw new Error('Сначала войдите');
    const allowed = {
      display_name: String(fields.display_name || '').trim(),
      username: fields.username ? String(fields.username).trim().toLowerCase().replace(/^@+/, '') : null,
      bio: fields.bio == null ? null : String(fields.bio).slice(0, 300),
      avatar_url: fields.avatar_url || null
    };
    const { data, error } = await window.EV_SUPABASE.from('profiles')
      .update(allowed).eq('id', session.user.id)
      .select('id, username, display_name, avatar_url, bio').single();
    if (error) throw error;
    return data;
  }
};
