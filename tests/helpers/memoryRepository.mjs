// In-memory stand-in for createRepository (server/db.js), same interface.
// `clock()` returns "YYYY-MM-DD HH:MM:SS", like the database columns.

function comparePublished(a, b) {
  const left = a.published_at ?? a.created_at;
  const right = b.published_at ?? b.created_at;
  return left === right ? b.id - a.id : left < right ? 1 : -1;
}

export function createMemoryRepository({ clock }) {
  const users = [];
  const sessions = new Map();
  const posts = [];
  let nextUserId = 1;
  let nextPostId = 1;
  const isPublished = (post, now) => post.status === "published" && (!post.published_at || post.published_at <= now);
  const copy = (value) => (value ? { ...value } : null);

  return {
    users,
    sessions,
    posts,

    addUser({ username, displayName = username, passwordHash, isActive = 1 }) {
      const user = { id: nextUserId++, username, display_name: displayName, password_hash: passwordHash, is_active: isActive };
      users.push(user);
      return user;
    },

    addPost(fields) {
      const now = clock();
      const post = {
        id: nextPostId++,
        excerpt_pt: "",
        excerpt_en: "",
        cover_image_url: null,
        status: "draft",
        published_at: null,
        created_at: now,
        updated_at: now,
        ...fields,
      };
      posts.push(post);
      return post;
    },

    async findUserByUsername(username) {
      return copy(users.find((user) => user.username.toLowerCase() === username.toLowerCase()));
    },
    async findUserById(id) {
      return copy(users.find((user) => user.id === id));
    },
    async saveUser({ username, displayName, passwordHash }) {
      const user = users.find((item) => item.username === username);
      if (user) {
        Object.assign(user, { display_name: displayName, password_hash: passwordHash, is_active: 1 });
        return "updated";
      }
      this.addUser({ username, displayName, passwordHash });
      return "created";
    },

    async createSession({ idHash, userId, csrfToken, createdAtMs, expiresAtMs }) {
      sessions.set(idHash, {
        id_hash: idHash,
        user_id: userId,
        csrf_token: csrfToken,
        created_at_ms: createdAtMs,
        last_seen_ms: createdAtMs,
        expires_at_ms: expiresAtMs,
      });
    },
    async findSession(idHash) {
      const session = sessions.get(idHash);
      const user = session && users.find((item) => item.id === session.user_id);
      if (!session || !user) return null;
      return { ...session, username: user.username, display_name: user.display_name, is_active: user.is_active };
    },
    async touchSession(idHash, lastSeenMs) {
      const session = sessions.get(idHash);
      if (session) session.last_seen_ms = lastSeenMs;
    },
    async deleteSession(idHash) {
      sessions.delete(idHash);
    },
    async deleteUserSessions(userId) {
      for (const [key, session] of sessions) if (session.user_id === userId) sessions.delete(key);
    },
    async deleteExpiredSessions({ nowMs, idleCutoffMs }) {
      for (const [key, session] of sessions) {
        if (session.expires_at_ms <= nowMs || session.last_seen_ms <= idleCutoffMs) sessions.delete(key);
      }
    },

    async listPublishedPosts(now) {
      return posts.filter((post) => isPublished(post, now)).sort(comparePublished).map(copy);
    },
    async findPublishedPostBySlug(slug, now) {
      return copy(posts.find((post) => post.slug === slug && isPublished(post, now)));
    },
    async listAllPosts({ status = null, q = "" } = {}) {
      const term = q.toLowerCase();
      return posts
        .filter((post) => !status || post.status === status)
        .filter((post) => !term || [post.title_pt, post.title_en, post.slug].some((value) => String(value ?? "").toLowerCase().includes(term)))
        .sort(comparePublished)
        .map(copy);
    },
    async setPostStatus(id, { status, published_at }) {
      const post = posts.find((item) => item.id === id);
      if (post) Object.assign(post, { status, published_at, updated_at: clock() });
    },
    async findPostById(id) {
      return copy(posts.find((post) => post.id === id));
    },
    async slugTaken(slug, exceptId = 0) {
      return posts.some((post) => post.slug === slug && post.id !== exceptId);
    },
    async insertPost(columns) {
      return this.addPost(columns).id;
    },
    async updatePost(id, columns) {
      const post = posts.find((item) => item.id === id);
      if (post) Object.assign(post, columns, { updated_at: clock() });
    },
    async deletePost(id) {
      const index = posts.findIndex((post) => post.id === id);
      if (index === -1) return false;
      posts.splice(index, 1);
      return true;
    },
  };
}
