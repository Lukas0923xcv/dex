const express = require('express');
const router = express.Router();
const db = require('../db/index');
const crypto = require('crypto');

// Error Response Sanitization Helper
function sendError(res, err, status = 500) {
  console.error('API Error:', err);
  const message = (process.env.NODE_ENV === 'production')
    ? 'An unexpected error occurred. Please try again later.'
    : (err && err.message ? err.message : 'Unknown error');
  return res.status(status).json({ error: message });
}

// Constant-time token comparison helper to prevent timing side-channel attacks
function safeCompareTokens(provided, secret) {
  if (typeof provided !== 'string' || typeof secret !== 'string') return false;
  const hashProvided = crypto.createHash('sha256').update(provided).digest();
  const hashSecret = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(hashProvided, hashSecret);
}

// Optional Authentication Middleware: Enforces authorization if API_SECRET_KEY is configured
function requireAuth(req, res, next) {
  const secretKey = process.env.API_SECRET_KEY;
  if (!secretKey) {
    return next();
  }

  const authHeader = req.headers['authorization'];
  const apiKeyHeader = req.headers['x-api-key'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : (typeof apiKeyHeader === 'string' ? apiKeyHeader.trim() : '');

  if (!token || !safeCompareTokens(token, secretKey.trim())) {
    return res.status(401).json({ error: 'Unauthorized: valid API key required.' });
  }

  next();
}

// Health Check
router.get('/health', (req, res) => {
  try {
    const row = db.prepare('SELECT COUNT(*) as count FROM pokemon').get();
    const rawCfUser = req.headers['cf-access-authenticated-user-email'];
    const safeCfUser = (typeof rawCfUser === 'string' && rawCfUser.length < 256)
      ? rawCfUser.replace(/[^a-zA-Z0-9@._+-]/g, '')
      : undefined;
    res.json({
      status: 'ok',
      uptime: process.uptime(),
      pokemonCount: row ? row.count : 0,
      walMode: true,
      cloudflareUser: safeCfUser
    });
  } catch (err) {
    sendError(res, err);
  }
});

// --- Accounts Management ---
// GET /api/accounts
router.get('/accounts', (req, res) => {
  try {
    const accounts = db.prepare('SELECT id, name, created_at as createdAt FROM user_accounts ORDER BY created_at ASC').all();
    if (accounts.length === 0) {
      const now = new Date().toISOString();
      db.prepare("INSERT INTO user_accounts (id, name, created_at) VALUES ('default', 'Haupt-Account', ?)").run(now);
      return res.json([{ id: 'default', name: 'Haupt-Account', createdAt: now }]);
    }
    res.json(accounts);
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/accounts
router.post('/accounts', requireAuth, (req, res) => {
  try {
    const { name } = req.body;
    let cleanName = (name && typeof name === 'string' && name.trim()) ? name.trim() : 'Neuer Account';
    cleanName = cleanName.slice(0, 100);
    const id = `acc_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();
    db.prepare('INSERT INTO user_accounts (id, name, created_at) VALUES (?, ?, ?)').run(id, cleanName, now);
    res.status(201).json({ id, name: cleanName, createdAt: now });
  } catch (err) {
    sendError(res, err);
  }
});

// PUT /api/accounts/:id
router.put('/accounts/:id', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Name ist erforderlich' });
    }
    const cleanName = name.trim().slice(0, 100);
    db.prepare('UPDATE user_accounts SET name = ? WHERE id = ?').run(cleanName, id);
    res.json({ id, name: cleanName });
  } catch (err) {
    sendError(res, err);
  }
});

// DELETE /api/accounts/:id
router.delete('/accounts/:id', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const total = db.prepare('SELECT COUNT(*) as count FROM user_accounts').get().count;
    if (total <= 1) {
      return res.status(400).json({ error: 'Mindestens ein Account muss bestehen bleiben.' });
    }
    db.exec('BEGIN TRANSACTION;');
    try {
      db.prepare('DELETE FROM user_progress_v2 WHERE account_id = ?').run(id);
      db.prepare('DELETE FROM user_accounts WHERE id = ?').run(id);
      db.exec('COMMIT;');
      res.json({ success: true, deletedId: id });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/pokemon
router.get('/pokemon', (req, res) => {
  try {
    const {
      category,
      generation,
      search,
      type,
      status, // 'all', 'caught', 'uncaught'
      collectionId,
      releasedOnly,
      shadowOnly,
      shinyOnly,
      limit = 2500,
      offset = 0,
      accountId = 'default',
      dexScope
    } = req.query;

    const effectiveAccountId = accountId || 'default';
    const effectiveScope = dexScope || (collectionId ? `custom:${collectionId}` : (category && category !== 'all' ? category : 'standard'));

    let sql = `
      SELECT 
        p.id,
        p.dex_nr as dexNr,
        p.name,
        p.names_json as namesJson,
        p.form_id as formId,
        p.form_name as formName,
        p.category,
        p.generation,
        p.type1,
        p.type2,
        p.sprite_url as spriteUrl,
        p.shiny_sprite_url as shinySpriteUrl,
        p.fallback_sprite_url as fallbackSpriteUrl,
        p.fallback_shiny_url as fallbackShinyUrl,
        p.official_artwork_url as officialArtworkUrl,
        p.has_shiny as hasShiny,
        p.has_shadow as hasShadow,
        p.has_shadow_shiny as hasShadowShiny,
        p.is_mega as isMega,
        p.is_form as isForm,
        p.is_costume as isCostume,
        p.is_gender_difference as isGenderDifference,
        p.released_in_go as releasedInGo,
        COALESCE(up.caught, 0) as caught,
        COALESCE(up.shiny_caught, 0) as shinyCaught,
        COALESCE(up.lucky_caught, 0) as luckyCaught,
        COALESCE(up.hundo_caught, 0) as hundoCaught,
        COALESCE(up.shadow_caught, 0) as shadowCaught,
        COALESCE(up.purified_caught, 0) as purifiedCaught,
        COALESCE(up.gender_m_caught, 0) as genderMCaught,
        COALESCE(up.gender_f_caught, 0) as genderFCaught,
        COALESCE(up.xxl_caught, 0) as xxlCaught,
        COALESCE(up.xxs_caught, 0) as xxsCaught,
        COALESCE(up.bg_caught, 0) as bgCaught,
        up.notes,
        up.updated_at as updatedAt,
        CASE WHEN EXISTS (
          SELECT 1 FROM custom_collection_items cci 
          WHERE cci.pokemon_id = p.id ${collectionId ? 'AND cci.collection_id = ?' : ''}
        ) THEN 1 ELSE 0 END as inCollection
      FROM pokemon p
      LEFT JOIN user_progress_v2 up ON (p.id = up.pokemon_id AND up.account_id = ? AND up.dex_scope = ?)
      WHERE 1=1
    `;

    const params = [];
    if (collectionId) {
      params.push(collectionId);
    }
    params.push(effectiveAccountId, effectiveScope);

    if (collectionId) {
      sql += ` AND EXISTS (SELECT 1 FROM custom_collection_items cci_filter WHERE cci_filter.pokemon_id = p.id AND cci_filter.collection_id = ?)`;
      params.push(collectionId);
    }

    if (category && category !== 'all') {
      if (category === 'shiny') {
        sql += ` AND p.has_shiny = 1`;
      } else if (category === 'shadow' || category === 'crypto') {
        sql += ` AND p.has_shadow = 1`;
      } else {
        sql += ` AND p.category = ?`;
        params.push(category);
      }
    }

    if (shadowOnly === 'true' || shadowOnly === '1') {
      sql += ` AND p.has_shadow = 1`;
    }

    if (shinyOnly === 'true' || shinyOnly === '1') {
      if (category === 'shadow' || category === 'crypto' || shadowOnly === 'true' || shadowOnly === '1') {
        sql += ` AND p.has_shadow_shiny = 1`;
      } else {
        sql += ` AND p.has_shiny = 1`;
      }
    }

    if (generation && generation !== 'all') {
      const genNum = parseInt(generation, 10);
      if (!isNaN(genNum)) {
        sql += ` AND p.generation = ?`;
        params.push(genNum);
      }
    }

    if (type && type !== 'all') {
      sql += ` AND (LOWER(p.type1) = LOWER(?) OR LOWER(p.type2) = LOWER(?))`;
      params.push(type, type);
    }

    if (search && search.trim()) {
      const rawQuery = search.trim().toLowerCase();
      let q = rawQuery;
      let requireShadow = false;
      let requireShiny = false;
      let requireMega = false;

      if (q === 'crypto' || q === 'shadow' || q === 'schatten') {
        requireShadow = true;
        q = '';
      } else if (q.startsWith('crypto ') || q.startsWith('shadow ') || q.startsWith('schatten ')) {
        requireShadow = true;
        q = q.replace(/^(crypto|shadow|schatten)\s+/, '');
      }

      if (q === 'shiny' || q === 'schillernd' || q === 'schillernde') {
        requireShiny = true;
        q = '';
      } else if (q.startsWith('shiny ') || q.startsWith('schillernd ')) {
        requireShiny = true;
        q = q.replace(/^(shiny|schillernd)\s+/, '');
      }

      if (q === 'mega') {
        requireMega = true;
        q = '';
      } else if (q.startsWith('mega ')) {
        requireMega = true;
        q = q.replace(/^mega\s+/, '');
      }

      if (requireShadow && requireShiny) {
        sql += ` AND p.has_shadow_shiny = 1`;
      } else {
        if (requireShadow) {
          sql += ` AND p.has_shadow = 1`;
        }
        if (requireShiny) {
          sql += ` AND p.has_shiny = 1`;
        }
      }
      if (requireMega) {
        sql += ` AND (p.category = 'mega' OR p.is_mega = 1)`;
      }

      if (q) {
        const num = parseInt(q, 10);
        const term = `%${q}%`;
        if (!isNaN(num)) {
          sql += ` AND (p.dex_nr = ? OR LOWER(p.name) LIKE ?)`;
          params.push(num, term);
        } else {
          sql += ` AND (LOWER(p.name) LIKE ? OR LOWER(COALESCE(p.form_name, '')) LIKE ? OR LOWER(COALESCE(p.names_json, '')) LIKE ?)`;
          params.push(term, term, term);
        }
      }
    }

    if (status === 'caught') {
      if (category === 'shiny') {
        sql += ` AND up.shiny_caught = 1`;
      } else if (category === 'shadow' || category === 'crypto') {
        sql += ` AND up.shadow_caught = 1`;
      } else {
        sql += ` AND up.caught = 1`;
      }
    } else if (status === 'uncaught') {
      if (category === 'shiny') {
        sql += ` AND (up.shiny_caught IS NULL OR up.shiny_caught = 0)`;
      } else if (category === 'shadow' || category === 'crypto') {
        sql += ` AND (up.shadow_caught IS NULL OR up.shadow_caught = 0)`;
      } else {
        sql += ` AND (up.caught IS NULL OR up.caught = 0)`;
      }
    }

    if (releasedOnly !== 'false' && releasedOnly !== '0') {
      sql += ` AND p.released_in_go = 1`;
    }

    // Sort order and pagination with bounded safe integers
    const safeLimit = Math.min(Math.max(1, parseInt(limit, 10) || 2500), 5000);
    const safeOffset = Math.max(0, parseInt(offset, 10) || 0);
    sql += ` ORDER BY p.dex_nr ASC, p.category ASC, p.id ASC LIMIT ? OFFSET ?`;
    params.push(safeLimit, safeOffset);

    const rows = db.prepare(sql).all(...params);

    // Convert integer booleans
    const result = rows.map(r => ({
      ...r,
      names: r.namesJson ? JSON.parse(r.namesJson) : undefined,
      hasShiny: Boolean(r.hasShiny),
      hasShadow: Boolean(r.hasShadow),
      hasShadowShiny: Boolean(r.hasShadowShiny),
      isMega: Boolean(r.isMega),
      isForm: Boolean(r.isForm),
      isCostume: Boolean(r.isCostume),
      isGenderDifference: Boolean(r.isGenderDifference),
      releasedInGo: Boolean(r.releasedInGo),
      caught: Boolean(r.caught),
      shinyCaught: Boolean(r.shinyCaught),
      luckyCaught: Boolean(r.luckyCaught),
      hundoCaught: Boolean(r.hundoCaught),
      shadowCaught: Boolean(r.shadowCaught),
      purifiedCaught: Boolean(r.purifiedCaught),
      genderMCaught: Boolean(r.genderMCaught),
      genderFCaught: Boolean(r.genderFCaught),
      xxlCaught: Boolean(r.xxlCaught),
      xxsCaught: Boolean(r.xxsCaught),
      bgCaught: Boolean(r.bgCaught),
      inCollection: Boolean(r.inCollection)
    }));

    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/progress/toggle
router.post('/progress/toggle', requireAuth, (req, res) => {
  try {
    const { pokemonId, type = 'caught', accountId = 'default', dexScope = 'standard' } = req.body;
    if (!pokemonId || typeof pokemonId !== 'string' || pokemonId.length > 100 || !/^[a-zA-Z0-9_.-]+$/.test(pokemonId)) {
      return res.status(400).json({ error: 'Valid pokemonId is required' });
    }
    const safeAccountId = (typeof accountId === 'string' && accountId.length <= 100) ? accountId : 'default';
    const safeScope = (typeof dexScope === 'string' && dexScope.length <= 100) ? dexScope : 'standard';

    const fieldMap = {
      caught: 'caught',
      shiny: 'shiny_caught',
      lucky: 'lucky_caught',
      hundo: 'hundo_caught',
      shadow: 'shadow_caught',
      purified: 'purified_caught',
      gender_m: 'gender_m_caught',
      gender_f: 'gender_f_caught',
      xxl: 'xxl_caught',
      xxs: 'xxs_caught',
      bg: 'bg_caught'
    };
    const field = fieldMap[type] || 'caught';
    const now = new Date().toISOString();

    const existing = db.prepare('SELECT * FROM user_progress_v2 WHERE account_id = ? AND dex_scope = ? AND pokemon_id = ?').get(safeAccountId, safeScope, pokemonId);

    let newVal = 1;
    if (existing) {
      newVal = existing[field] ? 0 : 1;
      db.prepare(`
        UPDATE user_progress_v2
        SET ${field} = ?, updated_at = ?
        WHERE account_id = ? AND dex_scope = ? AND pokemon_id = ?
      `).run(newVal, now, safeAccountId, safeScope, pokemonId);
    } else {
      db.prepare(`
        INSERT INTO user_progress_v2 (account_id, dex_scope, pokemon_id, ${field}, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(safeAccountId, safeScope, pokemonId, 1, now);
      newVal = 1;
    }

    res.json({
      pokemonId,
      type,
      accountId: safeAccountId,
      dexScope: safeScope,
      value: Boolean(newVal),
      updatedAt: now
    });
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/progress/summary
// Caught / shiny / shadow flags of every dex view (not custom lists) for one account, so the
// client can show each view's completion without loading the full Pokémon list per view.
router.get('/progress/summary', (req, res) => {
  try {
    const accountId = typeof req.query.accountId === 'string' && req.query.accountId.length <= 100
      ? req.query.accountId
      : 'default';
    const rows = db.prepare(`
      SELECT dex_scope as scope, pokemon_id as id, caught, shiny_caught as shiny, shadow_caught as shadow
      FROM user_progress_v2
      WHERE account_id = ? AND dex_scope NOT LIKE 'custom:%'
        AND (caught = 1 OR shiny_caught = 1 OR shadow_caught = 1)
    `).all(accountId);
    const scopes = {};
    for (const r of rows) {
      if (!scopes[r.scope]) scopes[r.scope] = {};
      scopes[r.scope][r.id] = { caught: Boolean(r.caught), shinyCaught: Boolean(r.shiny), shadowCaught: Boolean(r.shadow) };
    }
    res.json({ accountId, scopes });
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/progress/batch
router.post('/progress/batch', requireAuth, (req, res) => {
  try {
    const { pokemonIds = [], caught, shinyCaught, shadowCaught, accountId = 'default', dexScope = 'standard' } = req.body;
    if (!Array.isArray(pokemonIds) || pokemonIds.length === 0) {
      return res.status(400).json({ error: 'pokemonIds array required' });
    }
    if (pokemonIds.length > 5000) {
      return res.status(400).json({ error: 'Maximum 5000 pokemonIds allowed per batch request' });
    }
    const safePokemonIds = pokemonIds.filter(id => typeof id === 'string' && id.length > 0 && id.length < 100 && /^[a-zA-Z0-9_.-]+$/.test(id));
    const safeAccountId = (typeof accountId === 'string' && accountId.length <= 100) ? accountId : 'default';
    const safeScope = (typeof dexScope === 'string' && dexScope.length <= 100) ? dexScope : 'standard';

    const now = new Date().toISOString();
    const upsertStmt = db.prepare(`
      INSERT INTO user_progress_v2 (account_id, dex_scope, pokemon_id, caught, shiny_caught, shadow_caught, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(account_id, dex_scope, pokemon_id) DO UPDATE SET
        caught = COALESCE(?, caught),
        shiny_caught = COALESCE(?, shiny_caught),
        shadow_caught = COALESCE(?, shadow_caught),
        updated_at = ?
    `);

    db.exec('BEGIN TRANSACTION;');
    for (const id of safePokemonIds) {
      const cVal = caught !== undefined ? (caught ? 1 : 0) : null;
      const sVal = shinyCaught !== undefined ? (shinyCaught ? 1 : 0) : null;
      const shVal = shadowCaught !== undefined ? (shadowCaught ? 1 : 0) : null;
      upsertStmt.run(safeAccountId, safeScope, id, cVal || 0, sVal || 0, shVal || 0, now, cVal, sVal, shVal, now);
    }
    db.exec('COMMIT;');

    res.json({ success: true, count: safePokemonIds.length, accountId: safeAccountId, dexScope: safeScope });
  } catch (err) {
    db.exec('ROLLBACK;');
    sendError(res, err);
  }
});

// POST /api/progress/reset
router.post('/progress/reset', requireAuth, (req, res) => {
  try {
    const { accountId = 'default', dexScope, confirm } = req.body;
    if (!dexScope && confirm !== true && req.query.confirm !== 'true') {
      return res.status(400).json({ error: 'Confirmation required. Pass { confirm: true } to reset all progress.' });
    }
    if (dexScope) {
      db.prepare('DELETE FROM user_progress_v2 WHERE account_id = ? AND dex_scope = ?').run(accountId, dexScope);
    } else {
      db.prepare('DELETE FROM user_progress_v2 WHERE account_id = ?').run(accountId);
    }
    res.json({ success: true, accountId, dexScope });
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/collections
router.get('/collections', (req, res) => {
  try {
    const accountId = req.query.accountId || 'default';
    const rawCollections = db.prepare(`
      SELECT 
        c.id,
        c.name,
        c.description,
        c.color,
        c.category_type as categoryType,
        c.variant_mode as variantMode,
        c.track_shiny as trackShiny,
        c.track_hundo as trackHundo,
        c.track_gender as trackGender,
        c.track_background as trackBackground,
        c.track_size as trackSize,
        c.created_at as createdAt,
        COUNT(cci.pokemon_id) as totalItems,
        SUM(CASE 
          WHEN c.category_type = 'lucky' THEN (CASE WHEN up.lucky_caught = 1 THEN 1 ELSE 0 END)
          WHEN c.category_type = 'shadow' THEN (CASE WHEN up.shadow_caught = 1 THEN 1 ELSE 0 END)
          WHEN c.category_type = 'purified' THEN (CASE WHEN up.purified_caught = 1 THEN 1 ELSE 0 END)
          WHEN c.track_shiny = 1 THEN (CASE WHEN up.shiny_caught = 1 THEN 1 ELSE 0 END)
          ELSE (CASE WHEN up.caught = 1 THEN 1 ELSE 0 END)
        END) as caughtItems
      FROM custom_collections c
      LEFT JOIN custom_collection_items cci ON c.id = cci.collection_id
      LEFT JOIN user_progress_v2 up ON (cci.pokemon_id = up.pokemon_id AND up.account_id = ? AND up.dex_scope = ('custom:' || c.id))
      GROUP BY c.id
      ORDER BY c.created_at ASC
    `).all(accountId);

    const collections = rawCollections.map(c => {
      let total = c.totalItems || 0;
      let caught = c.caughtItems || 0;

      // If collection has no explicit items (e.g. preset/rule-based), calculate dynamic pool count
      if (total === 0) {
        const isShadowColl = c.categoryType === 'shadow' || c.categoryType === 'purified' || (c.name && (c.name.toLowerCase().includes('crypto') || c.name.toLowerCase().includes('shadow') || c.name.toLowerCase().includes('schatten')));
        let condition = '';
        if (c.categoryType === 'mega') {
          condition = "(p.category = 'mega' OR p.is_mega = 1)";
        } else if (c.categoryType === 'dynamax' || c.categoryType === 'gigantamax') {
          condition = c.categoryType === 'dynamax' ? "p.category = 'dynamax'" : "p.category = 'gigantamax'";
        } else if (c.categoryType === 'event') {
          condition = "(p.category = 'costume' OR p.is_costume = 1)";
        } else if (isShadowColl) {
          condition = "p.has_shadow = 1";
        } else if (c.variantMode === 'single') {
          condition = "p.category = 'standard'";
        } else {
          condition = "(p.category = 'standard' OR p.category = 'form')";
        }

        if (c.trackShiny) {
          condition += ' AND p.has_shiny = 1';
        }

        let caughtCol = 'up.caught';
        if (c.categoryType === 'lucky') caughtCol = 'up.lucky_caught';
        else if (isShadowColl) caughtCol = 'up.shadow_caught';
        else if (c.categoryType === 'purified') caughtCol = 'up.purified_caught';
        else if (c.trackShiny) caughtCol = 'up.shiny_caught';

        const fallbackRow = db.prepare(`
          SELECT 
            COUNT(*) as total,
            SUM(CASE WHEN ${caughtCol} = 1 THEN 1 ELSE 0 END) as caught
          FROM pokemon p
          LEFT JOIN user_progress_v2 up ON (p.id = up.pokemon_id AND up.account_id = ? AND up.dex_scope = ?)
          WHERE ${condition}
        `).get(accountId, `custom:${c.id}`);

        if (fallbackRow) {
          total = fallbackRow.total || 0;
          caught = fallbackRow.caught || 0;
        }
      }

      return {
        ...c,
        categoryType: c.categoryType || 'normal',
        variantMode: c.variantMode || 'multi',
        trackShiny: Boolean(c.trackShiny),
        trackHundo: Boolean(c.trackHundo),
        trackGender: Boolean(c.trackGender),
        trackBackground: Boolean(c.trackBackground),
        trackSize: Boolean(c.trackSize),
        totalItems: total,
        caughtItems: caught
      };
    });

    res.json(collections);
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/collection-items
router.get('/collection-items', (req, res) => {
  try {
    const rows = db.prepare('SELECT collection_id, pokemon_id FROM custom_collection_items').all();
    const map = {};
    for (const r of rows) {
      if (!map[r.collection_id]) map[r.collection_id] = [];
      map[r.collection_id].push(r.pokemon_id);
    }
    res.json(map);
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/collections/:id/items
router.get('/collections/:id/items', (req, res) => {
  try {
    const { id } = req.params;
    const rows = db.prepare('SELECT pokemon_id FROM custom_collection_items WHERE collection_id = ?').all(id);
    res.json({ pokemonIds: rows.map(r => r.pokemon_id) });
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/collections
router.post('/collections', requireAuth, (req, res) => {
  try {
    const {
      name,
      description = '',
      color = '#3b82f6',
      categoryType = 'normal',
      variantMode = 'multi',
      trackShiny = false,
      trackHundo = false,
      trackGender = false,
      trackBackground = false,
      trackSize = false,
      pokemonIds = []
    } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Collection name is required' });
    }

    const cleanName = name.trim().slice(0, 100);
    const cleanDesc = (typeof description === 'string' ? description.trim() : '').slice(0, 500);
    const cleanColor = (typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color.trim())) ? color.trim() : '#3b82f6';
    const cleanCategoryType = (typeof categoryType === 'string' && ['normal', 'lucky', 'shadow', 'purified', 'mega', 'event', 'dynamax', 'gigantamax'].includes(categoryType)) ? categoryType : 'normal';
    const cleanVariantMode = (typeof variantMode === 'string' && ['single', 'multi'].includes(variantMode)) ? variantMode : 'multi';

    const id = `coll_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO custom_collections (
        id, name, description, color, category_type, variant_mode,
        track_shiny, track_hundo, track_gender, track_background, track_size, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      cleanName,
      cleanDesc,
      cleanColor,
      cleanCategoryType,
      cleanVariantMode,
      trackShiny ? 1 : 0,
      trackHundo ? 1 : 0,
      trackGender ? 1 : 0,
      trackBackground ? 1 : 0,
      trackSize ? 1 : 0,
      now
    );

    if (Array.isArray(pokemonIds) && pokemonIds.length > 0) {
      const insertItem = db.prepare(`
        INSERT OR IGNORE INTO custom_collection_items (collection_id, pokemon_id, added_at)
        VALUES (?, ?, ?)
      `);
      db.exec('BEGIN TRANSACTION;');
      for (const pid of pokemonIds) {
        insertItem.run(id, pid, now);
      }
      db.exec('COMMIT;');
    }

    res.status(201).json({
      id,
      name: name.trim(),
      description: description.trim(),
      color,
      categoryType,
      variantMode,
      trackShiny: Boolean(trackShiny),
      trackHundo: Boolean(trackHundo),
      trackGender: Boolean(trackGender),
      trackBackground: Boolean(trackBackground),
      trackSize: Boolean(trackSize),
      createdAt: now,
      totalItems: Array.isArray(pokemonIds) ? pokemonIds.length : 0,
      caughtItems: 0
    });
  } catch (err) {
    sendError(res, err);
  }
});

// DELETE /api/collections (delete all custom collections)
router.delete('/collections', requireAuth, (req, res) => {
  try {
    if (req.query.confirm !== 'true' && req.body?.confirm !== true) {
      return res.status(400).json({ error: 'Confirmation required. Pass ?confirm=true to delete all collections.' });
    }
    const deleteItems = db.prepare('DELETE FROM custom_collection_items');
    const deleteCollections = db.prepare('DELETE FROM custom_collections');
    db.exec('BEGIN TRANSACTION;');
    try {
      deleteItems.run();
      deleteCollections.run();
      db.exec('COMMIT;');
      res.json({ success: true, message: 'All custom collections deleted' });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  } catch (err) {
    sendError(res, err);
  }
});

// DELETE /api/collections/:id
router.delete('/collections/:id', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    db.exec('BEGIN TRANSACTION;');
    try {
      db.prepare('DELETE FROM custom_collection_items WHERE collection_id = ?').run(id);
      db.prepare('DELETE FROM custom_collections WHERE id = ?').run(id);
      db.exec('COMMIT;');
      res.json({ success: true, deletedId: id });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/collections/:id/items
router.post('/collections/:id/items', requireAuth, (req, res) => {
  try {
    const { id: collectionId } = req.params;
    const { pokemonId } = req.body;
    if (!pokemonId) {
      return res.status(400).json({ error: 'pokemonId is required' });
    }

    const now = new Date().toISOString();
    db.prepare(`
      INSERT OR IGNORE INTO custom_collection_items (collection_id, pokemon_id, added_at)
      VALUES (?, ?, ?)
    `).run(collectionId, pokemonId, now);

    res.json({ success: true, collectionId, pokemonId });
  } catch (err) {
    sendError(res, err);
  }
});

// DELETE /api/collections/:id/items/:pokemonId
router.delete('/collections/:id/items/:pokemonId', requireAuth, (req, res) => {
  try {
    const { id: collectionId, pokemonId } = req.params;
    db.prepare(`
      DELETE FROM custom_collection_items 
      WHERE collection_id = ? AND pokemon_id = ?
    `).run(collectionId, pokemonId);

    res.json({ success: true, collectionId, pokemonId });
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/collections/:id/items/batch
router.post('/collections/:id/items/batch', requireAuth, (req, res) => {
  try {
    const { id: collectionId } = req.params;
    const { pokemonIds = [], mode = 'replace' } = req.body;
    if (!collectionId || typeof collectionId !== 'string' || collectionId.length > 100) {
      return res.status(400).json({ error: 'Invalid collection id' });
    }
    if (!Array.isArray(pokemonIds)) {
      return res.status(400).json({ error: 'pokemonIds must be an array' });
    }
    if (pokemonIds.length > 5000) {
      return res.status(400).json({ error: 'Maximum 5000 pokemonIds allowed per batch request' });
    }
    const safePokemonIds = pokemonIds.filter(id => typeof id === 'string' && id.length > 0 && id.length < 100 && /^[a-zA-Z0-9_.-]+$/.test(id));

    const now = new Date().toISOString();
    const insertStmt = db.prepare(`
      INSERT OR IGNORE INTO custom_collection_items (collection_id, pokemon_id, added_at)
      VALUES (?, ?, ?)
    `);

    db.exec('BEGIN TRANSACTION;');
    try {
      if (mode === 'replace') {
        db.prepare('DELETE FROM custom_collection_items WHERE collection_id = ?').run(collectionId);
      }
      for (const pid of safePokemonIds) {
        insertStmt.run(collectionId, pid, now);
      }
      db.exec('COMMIT;');
      res.json({ success: true, collectionId, count: safePokemonIds.length });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/stats
router.get('/stats', (req, res) => {
  try {
    const accountId = req.query.accountId || 'default';
    const dexScope = req.query.dexScope || 'standard';

    // Overall category stats
    const statsQuery = db.prepare(`
      SELECT 
        p.category,
        COUNT(p.id) as total,
        SUM(CASE WHEN up.caught = 1 THEN 1 ELSE 0 END) as caught,
        SUM(CASE WHEN p.has_shiny = 1 THEN 1 ELSE 0 END) as shinyTotal,
        SUM(CASE WHEN up.shiny_caught = 1 THEN 1 ELSE 0 END) as shinyCaught
      FROM pokemon p
      LEFT JOIN user_progress_v2 up ON (p.id = up.pokemon_id AND up.account_id = ? AND up.dex_scope = ?)
      GROUP BY p.category
    `).all(accountId, dexScope);

    // Generation stats
    const genQuery = db.prepare(`
      SELECT 
        p.generation,
        COUNT(p.id) as total,
        SUM(CASE WHEN up.caught = 1 THEN 1 ELSE 0 END) as caught
      FROM pokemon p
      LEFT JOIN user_progress_v2 up ON (p.id = up.pokemon_id AND up.account_id = ? AND up.dex_scope = ?)
      WHERE p.category = 'standard'
      GROUP BY p.generation
      ORDER BY p.generation ASC
    `).all(accountId, dexScope);

    res.json({
      categories: statsQuery,
      generations: genQuery
    });
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/export
router.get('/export', requireAuth, (req, res) => {
  try {
    const { collectionId } = req.query;

    if (collectionId) {
      const isPreset = collectionId.startsWith('preset:') ||
        ['standard', 'shiny', 'shadow', 'mega', 'dynamax', 'gigantamax', 'form', 'costume'].includes(collectionId);

      if (isPreset) {
        const presetKey = collectionId.replace(/^preset:/, '');
        const presetDefs = {
          standard: {
            name: 'Standard Dex',
            description: 'Official regular species',
            color: '#3b82f6',
            categoryType: 'normal',
            variantMode: 'multi',
            filterSql: "category = 'standard' AND released_in_go = 1",
            scope: 'standard'
          },
          shiny: {
            name: 'Shiny Dex',
            description: 'Unlocked Shiny Pokémon',
            color: '#f59e0b',
            categoryType: 'normal',
            variantMode: 'multi',
            trackShiny: 1,
            filterSql: "has_shiny = 1 AND released_in_go = 1",
            scope: 'shiny'
          },
          shadow: {
            name: 'Shadow Dex',
            description: 'Officially released Shadow Pokémon',
            color: '#a855f7',
            categoryType: 'shadow',
            variantMode: 'multi',
            filterSql: "has_shadow = 1 AND released_in_go = 1",
            scope: 'shadow'
          },
          mega: {
            name: 'Mega Dex',
            description: 'Mega and Primal evolutions',
            color: '#f43f5e',
            categoryType: 'mega',
            variantMode: 'multi',
            filterSql: "(category = 'mega' OR is_mega = 1) AND released_in_go = 1",
            scope: 'mega'
          },
          dynamax: {
            name: 'Dynamax Dex',
            description: 'Pokémon released as Dynamax',
            color: '#d946ef',
            categoryType: 'dynamax',
            variantMode: 'multi',
            filterSql: "category = 'dynamax' AND released_in_go = 1",
            scope: 'dynamax'
          },
          gigantamax: {
            name: 'Gigantamax Dex',
            description: 'Released Gigantamax forms',
            color: '#ef4444',
            categoryType: 'gigantamax',
            variantMode: 'multi',
            filterSql: "category = 'gigantamax' AND released_in_go = 1",
            scope: 'gigantamax'
          },
          form: {
            name: 'Forms Dex',
            description: 'Regional forms & alternative variants',
            color: '#6366f1',
            categoryType: 'normal',
            variantMode: 'multi',
            filterSql: "(category = 'form' OR is_form = 1 OR category = 'standard') AND released_in_go = 1",
            scope: 'form'
          },
          costume: {
            name: 'Costumes Dex',
            description: 'Event Pokémon with costumes & specials',
            color: '#ec4899',
            categoryType: 'event',
            variantMode: 'multi',
            filterSql: "(category = 'costume' OR is_costume = 1) AND released_in_go = 1",
            scope: 'costume'
          }
        };

        const def = presetDefs[presetKey];
        if (!def) {
          return res.status(404).json({ error: 'Preset collection not found' });
        }

        const matching = db.prepare(`SELECT id FROM pokemon WHERE ${def.filterSql}`).all();
        const collId = `preset_${presetKey}`;
        const now = new Date().toISOString();
        const collectionItems = matching.map(p => ({
          collection_id: collId,
          pokemon_id: p.id,
          added_at: now
        }));
        const rawProgress = db.prepare('SELECT * FROM user_progress_v2 WHERE dex_scope = ?').all(def.scope);
        const progressV2 = rawProgress.map(p => ({
          ...p,
          dex_scope: `custom:${collId}`,
          original_scope: def.scope
        }));

        const formattedColl = {
          id: collId,
          name: def.name,
          description: def.description,
          color: def.color,
          categoryType: def.categoryType,
          variantMode: def.variantMode,
          trackShiny: Boolean(def.trackShiny),
          trackHundo: false,
          trackGender: false,
          trackBackground: false,
          trackSize: false,
          createdAt: now,
          totalItems: collectionItems.length,
          caughtItems: rawProgress.filter(p => p.caught).length
        };

        return res.json({
          app: 'PokemonGoDexTracker',
          version: 2,
          type: 'collection',
          isPreset: true,
          presetKey,
          exportedAt: now,
          data: {
            collection: formattedColl,
            collections: [formattedColl],
            collectionItems,
            progressV2
          }
        });
      }

      const coll = db.prepare('SELECT * FROM custom_collections WHERE id = ?').get(collectionId);
      if (!coll) {
        return res.status(404).json({ error: 'Collection not found' });
      }
      const collectionItems = db.prepare('SELECT * FROM custom_collection_items WHERE collection_id = ?').all(collectionId);
      const progressV2 = db.prepare('SELECT * FROM user_progress_v2 WHERE dex_scope = ?').all(`custom:${collectionId}`);

      const formattedColl = {
        id: coll.id,
        name: coll.name,
        description: coll.description,
        color: coll.color,
        categoryType: coll.category_type || 'normal',
        variantMode: coll.variant_mode || 'multi',
        trackShiny: Boolean(coll.track_shiny),
        trackHundo: Boolean(coll.track_hundo),
        trackGender: Boolean(coll.track_gender),
        trackBackground: Boolean(coll.track_background),
        trackSize: Boolean(coll.track_size),
        createdAt: coll.created_at,
        totalItems: coll.total_items || 0,
        caughtItems: coll.caught_items || 0
      };

      return res.json({
        app: 'PokemonGoDexTracker',
        version: 2,
        type: 'collection',
        exportedAt: new Date().toISOString(),
        data: {
          collection: formattedColl,
          collections: [formattedColl],
          collectionItems,
          progressV2
        }
      });
    }

    const progress = db.prepare('SELECT * FROM user_progress').all();
    const progressV2 = db.prepare('SELECT * FROM user_progress_v2').all();
    const accounts = db.prepare('SELECT * FROM user_accounts').all();
    const collections = db.prepare('SELECT * FROM custom_collections').all();
    const collectionItems = db.prepare('SELECT * FROM custom_collection_items').all();

    res.json({
      app: 'PokemonGoDexTracker',
      version: 2,
      type: 'full',
      exportedAt: new Date().toISOString(),
      data: {
        progress,
        progressV2,
        accounts,
        collections,
        collectionItems
      }
    });
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/import
router.post('/import', requireAuth, (req, res) => {
  try {
    const backup = req.body;
    if (!backup || !backup.data) {
      return res.status(400).json({ error: 'Invalid backup file format' });
    }

    const targetCollectionId = req.query.collectionId;
    let {
      progress = [],
      progressV2 = [],
      accounts = [],
      collections = [],
      collectionItems = [],
      collection
    } = backup.data;

    // Bound array inputs to prevent DoS via memory exhaustion
    if (Array.isArray(progress) && progress.length > 10000) progress = progress.slice(0, 10000);
    if (Array.isArray(progressV2) && progressV2.length > 20000) progressV2 = progressV2.slice(0, 20000);
    if (Array.isArray(accounts) && accounts.length > 100) accounts = accounts.slice(0, 100);
    if (Array.isArray(collections) && collections.length > 500) collections = collections.slice(0, 500);
    if (Array.isArray(collectionItems) && collectionItems.length > 20000) collectionItems = collectionItems.slice(0, 20000);

    // Single collection import mode
    if (backup.type === 'collection' || collection || targetCollectionId) {
      const selectedColl = collection || (targetCollectionId ? collections.find(c => c.id === targetCollectionId) : collections[0]);
      if (!selectedColl) {
        return res.status(404).json({ error: 'Selected collection not found in backup file.' });
      }

      const collId = selectedColl.id;
      const relevantItems = collectionItems.filter(i => i.collection_id === collId || !i.collection_id);
      const relevantProgress = progressV2.filter(p => (p.dex_scope === `custom:${collId}` || p.dexScope === `custom:${collId}`));

      db.exec('BEGIN TRANSACTION;');
      try {
        const collStmt = db.prepare(`
          INSERT INTO custom_collections (
            id, name, description, color, category_type, variant_mode,
            track_shiny, track_hundo, track_gender, track_background, track_size, created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            description = excluded.description,
            color = excluded.color,
            category_type = excluded.category_type,
            variant_mode = excluded.variant_mode,
            track_shiny = excluded.track_shiny,
            track_hundo = excluded.track_hundo,
            track_gender = excluded.track_gender,
            track_background = excluded.track_background,
            track_size = excluded.track_size
        `);

        collStmt.run(
          selectedColl.id,
          selectedColl.name,
          selectedColl.description || '',
          selectedColl.color || '#3b82f6',
          selectedColl.category_type || selectedColl.categoryType || 'normal',
          selectedColl.variant_mode || selectedColl.variantMode || 'multi',
          selectedColl.track_shiny !== undefined ? (selectedColl.track_shiny ? 1 : 0) : (selectedColl.trackShiny ? 1 : 0),
          selectedColl.track_hundo !== undefined ? (selectedColl.track_hundo ? 1 : 0) : (selectedColl.trackHundo ? 1 : 0),
          selectedColl.track_gender !== undefined ? (selectedColl.track_gender ? 1 : 0) : (selectedColl.trackGender ? 1 : 0),
          selectedColl.track_background !== undefined ? (selectedColl.track_background ? 1 : 0) : (selectedColl.trackBackground ? 1 : 0),
          selectedColl.track_size !== undefined ? (selectedColl.track_size ? 1 : 0) : (selectedColl.trackSize ? 1 : 0),
          selectedColl.created_at || selectedColl.createdAt || new Date().toISOString()
        );

        // Replace collection items for this collection
        db.prepare('DELETE FROM custom_collection_items WHERE collection_id = ?').run(collId);
        const itemStmt = db.prepare(`
          INSERT OR IGNORE INTO custom_collection_items (collection_id, pokemon_id, added_at)
          VALUES (?, ?, ?)
        `);
        for (const ci of relevantItems) {
          itemStmt.run(collId, ci.pokemon_id || ci.pokemonId, ci.added_at || ci.addedAt || new Date().toISOString());
        }

        // Restore custom progress for this collection if provided
        if (relevantProgress.length > 0) {
          const progressStmt = db.prepare(`
            INSERT INTO user_progress_v2 (
              account_id, dex_scope, pokemon_id, caught, shiny_caught, lucky_caught, hundo_caught,
              shadow_caught, purified_caught, gender_m_caught, gender_f_caught,
              xxl_caught, xxs_caught, bg_caught, notes, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(account_id, dex_scope, pokemon_id) DO UPDATE SET
              caught = excluded.caught,
              shiny_caught = excluded.shiny_caught,
              lucky_caught = excluded.lucky_caught,
              hundo_caught = excluded.hundo_caught,
              shadow_caught = excluded.shadow_caught,
              purified_caught = excluded.purified_caught,
              gender_m_caught = excluded.gender_m_caught,
              gender_f_caught = excluded.gender_f_caught,
              xxl_caught = excluded.xxl_caught,
              xxs_caught = excluded.xxs_caught,
              bg_caught = excluded.bg_caught,
              notes = excluded.notes,
              updated_at = excluded.updated_at
          `);
          for (const p of relevantProgress) {
            progressStmt.run(
              p.account_id || p.accountId || 'default',
              `custom:${collId}`,
              p.pokemon_id || p.pokemonId,
              p.caught ? 1 : 0,
              p.shiny_caught || p.shinyCaught ? 1 : 0,
              p.lucky_caught || p.luckyCaught ? 1 : 0,
              p.hundo_caught || p.hundoCaught ? 1 : 0,
              p.shadow_caught || p.shadowCaught ? 1 : 0,
              p.purified_caught || p.purifiedCaught ? 1 : 0,
              p.gender_m_caught || p.genderMCaught ? 1 : 0,
              p.gender_f_caught || p.genderFCaught ? 1 : 0,
              p.xxl_caught || p.xxlCaught ? 1 : 0,
              p.xxs_caught || p.xxsCaught ? 1 : 0,
              p.bg_caught || p.bgCaught ? 1 : 0,
              p.notes || null,
              p.updated_at || p.updatedAt || new Date().toISOString()
            );
          }
        }

        db.exec('COMMIT;');
        return res.json({
          success: true,
          mode: 'collection',
          collectionName: selectedColl.name,
          collectionId: collId,
          itemsCount: relevantItems.length
        });
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }
    }

    // Full Restore Mode
    db.exec('BEGIN TRANSACTION;');
    try {
      // Restore Accounts if present
      if (Array.isArray(accounts) && accounts.length > 0) {
        const accStmt = db.prepare(`
          INSERT INTO user_accounts (id, name, created_at)
          VALUES (?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET name = excluded.name
        `);
        for (const a of accounts) {
          accStmt.run(a.id, a.name, a.created_at || a.createdAt || new Date().toISOString());
        }
      }

      // Restore Progress V2
      const progressV2Stmt = db.prepare(`
        INSERT INTO user_progress_v2 (
          account_id, dex_scope, pokemon_id, caught, shiny_caught, lucky_caught, hundo_caught,
          shadow_caught, purified_caught, gender_m_caught, gender_f_caught,
          xxl_caught, xxs_caught, bg_caught, notes, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(account_id, dex_scope, pokemon_id) DO UPDATE SET
          caught = excluded.caught,
          shiny_caught = excluded.shiny_caught,
          lucky_caught = excluded.lucky_caught,
          hundo_caught = excluded.hundo_caught,
          shadow_caught = excluded.shadow_caught,
          purified_caught = excluded.purified_caught,
          gender_m_caught = excluded.gender_m_caught,
          gender_f_caught = excluded.gender_f_caught,
          xxl_caught = excluded.xxl_caught,
          xxs_caught = excluded.xxs_caught,
          bg_caught = excluded.bg_caught,
          notes = excluded.notes,
          updated_at = excluded.updated_at
      `);

      if (Array.isArray(progressV2) && progressV2.length > 0) {
        for (const p of progressV2) {
          progressV2Stmt.run(
            p.account_id || p.accountId || 'default',
            p.dex_scope || p.dexScope || 'standard',
            p.pokemon_id || p.pokemonId,
            p.caught ? 1 : 0,
            p.shiny_caught || p.shinyCaught ? 1 : 0,
            p.lucky_caught || p.luckyCaught ? 1 : 0,
            p.hundo_caught || p.hundoCaught ? 1 : 0,
            p.shadow_caught || p.shadowCaught ? 1 : 0,
            p.purified_caught || p.purifiedCaught ? 1 : 0,
            p.gender_m_caught || p.genderMCaught ? 1 : 0,
            p.gender_f_caught || p.genderFCaught ? 1 : 0,
            p.xxl_caught || p.xxlCaught ? 1 : 0,
            p.xxs_caught || p.xxsCaught ? 1 : 0,
            p.bg_caught || p.bgCaught ? 1 : 0,
            p.notes || null,
            p.updated_at || p.updatedAt || new Date().toISOString()
          );
        }
      } else if (Array.isArray(progress) && progress.length > 0) {
        // Fallback for legacy v1 backups
        for (const p of progress) {
          progressV2Stmt.run(
            'default',
            'standard',
            p.pokemon_id,
            p.caught ? 1 : 0,
            p.shiny_caught ? 1 : 0,
            p.lucky_caught ? 1 : 0,
            p.hundo_caught ? 1 : 0,
            p.shadow_caught ? 1 : 0,
            p.purified_caught ? 1 : 0,
            p.gender_m_caught ? 1 : 0,
            p.gender_f_caught ? 1 : 0,
            p.xxl_caught ? 1 : 0,
            p.xxs_caught ? 1 : 0,
            p.bg_caught ? 1 : 0,
            p.notes || null,
            p.updated_at || new Date().toISOString()
          );
        }
      }

      // Restore Collections
      const collStmt = db.prepare(`
        INSERT INTO custom_collections (
          id, name, description, color, category_type, variant_mode,
          track_shiny, track_hundo, track_gender, track_background, track_size, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description,
          color = excluded.color,
          category_type = excluded.category_type,
          variant_mode = excluded.variant_mode,
          track_shiny = excluded.track_shiny,
          track_hundo = excluded.track_hundo,
          track_gender = excluded.track_gender,
          track_background = excluded.track_background,
          track_size = excluded.track_size
      `);

      for (const c of collections) {
        collStmt.run(
          c.id,
          c.name,
          c.description || '',
          c.color || '#3b82f6',
          c.category_type || c.categoryType || 'normal',
          c.variant_mode || c.variantMode || 'multi',
          c.track_shiny ? 1 : 0,
          c.track_hundo ? 1 : 0,
          c.track_gender ? 1 : 0,
          c.track_background ? 1 : 0,
          c.track_size ? 1 : 0,
          c.created_at || c.createdAt || new Date().toISOString()
        );
      }

      // Restore Collection Items
      const itemStmt = db.prepare(`
        INSERT OR IGNORE INTO custom_collection_items (collection_id, pokemon_id, added_at)
        VALUES (?, ?, ?)
      `);

      for (const ci of collectionItems) {
        itemStmt.run(ci.collection_id, ci.pokemon_id, ci.added_at || new Date().toISOString());
      }

      db.exec('COMMIT;');
      res.json({
        success: true,
        imported: {
          accountsCount: accounts.length,
          progressCount: progressV2.length || progress.length,
          collectionsCount: collections.length,
          itemsCount: collectionItems.length
        }
      });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/proxy-image?url=...
const https = require('https');

// Strict allowlist of public image CDNs to prevent SSRF (Server-Side Request Forgery)
const ALLOWED_IMAGE_HOSTS = new Set([
  'raw.githubusercontent.com',
  'pokemon-go-api.github.io',
  'assets.pokemon.com',
  'images.pokemontcg.io'
]);

function isValidImageUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const hostname = parsed.hostname.toLowerCase();
    // Reject IP addresses, localhost, internal hostnames
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
      return false;
    }
    return ALLOWED_IMAGE_HOSTS.has(hostname);
  } catch {
    return false;
  }
}

router.get('/proxy-image', (req, res) => {
  const imageUrl = req.query.url;
  if (!imageUrl || typeof imageUrl !== 'string' || !isValidImageUrl(imageUrl)) {
    return res.status(400).send('Invalid or untrusted image URL');
  }

  const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB limit

  const fetchWithSafeRedirect = (targetUrl, maxRedirects = 2) => {
    if (!isValidImageUrl(targetUrl)) {
      return res.status(400).send('Invalid redirect destination');
    }

    let isTerminated = false;
    const proxyReq = https.get(targetUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DexTracker/1.0)' },
      timeout: 5000
    }, remoteRes => {
      if (remoteRes.statusCode >= 300 && remoteRes.statusCode < 400 && remoteRes.headers.location && maxRedirects > 0) {
        remoteRes.resume();
        try {
          const resolvedRedirect = new URL(remoteRes.headers.location, targetUrl).toString();
          return fetchWithSafeRedirect(resolvedRedirect, maxRedirects - 1);
        } catch {
          return res.status(400).send('Invalid redirect URL');
        }
      }

      if (remoteRes.statusCode !== 200) {
        remoteRes.resume();
        return res.status(remoteRes.statusCode).send('Upstream image error');
      }

      const contentLength = parseInt(remoteRes.headers['content-length'], 10);
      if (!isNaN(contentLength) && contentLength > MAX_IMAGE_BYTES) {
        remoteRes.resume();
        isTerminated = true;
        return res.status(413).send('Image exceeds maximum allowed size (10MB)');
      }

      const contentType = remoteRes.headers['content-type'] || 'image/png';
      if (!contentType.startsWith('image/')) {
        remoteRes.resume();
        return res.status(400).send('Remote resource is not an image');
      }

      res.set('Content-Type', contentType);
      res.set('Cache-Control', 'public, max-age=86400');
      res.set('X-Content-Type-Options', 'nosniff');

      let downloadedBytes = 0;
      remoteRes.on('data', chunk => {
        downloadedBytes += chunk.length;
        if (downloadedBytes > MAX_IMAGE_BYTES && !isTerminated) {
          isTerminated = true;
          remoteRes.destroy();
          proxyReq.destroy();
          if (!res.headersSent) {
            res.status(413).send('Image exceeds maximum allowed size (10MB)');
          } else {
            res.destroy();
          }
        }
      });

      remoteRes.pipe(res);
    });

    req.on('close', () => {
      if (!proxyReq.destroyed) {
        proxyReq.destroy();
      }
    });

    proxyReq.on('timeout', () => {
      proxyReq.destroy();
      if (!res.headersSent) res.status(504).send('Gateway timeout');
    });

    proxyReq.on('error', err => {
      if (!res.headersSent) res.status(502).send('Error fetching upstream image');
    });
  };

  fetchWithSafeRedirect(imageUrl);
});

module.exports = router;

