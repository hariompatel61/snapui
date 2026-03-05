const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../lib/supabase');
const { verifyToken } = require('../middleware/auth');

// POST /api/screenshots/save  – Save screenshot metadata (URL from Imgur)
router.post('/save', verifyToken, async (req, res) => {
    try {
        const { imgurUrl, imgurId, title, xpath, pageUrl, pageTitle } = req.body;
        if (!imgurUrl) return res.status(400).json({ error: 'imgurUrl is required' });

        const userId = req.user.id;

        // Check plan limits
        const { data: subscription } = await supabaseAdmin
            .from('subscriptions').select('plan').eq('user_id', userId).single();
        const plan = subscription?.plan || 'free';

        const limits = { free: 500, starter: 2000, pro: -1, team: -1 };
        const limit = limits[plan] ?? 500;

        if (limit !== -1) {
            const { count } = await supabaseAdmin
                .from('screenshots').select('id', { count: 'exact' }).eq('user_id', userId);
            if (count >= limit) {
                return res.status(403).json({ error: `Screenshot limit reached for ${plan} plan`, limit });
            }
        }

        const { data, error } = await supabaseAdmin.from('screenshots').insert({
            user_id: userId,
            imgur_url: imgurUrl,
            imgur_id: imgurId || null,
            title: title || 'Untitled Screenshot',
            xpath,
            page_url: pageUrl,
            page_title: pageTitle,
            plan
        }).select().single();

        if (error) throw error;
        res.json({ screenshot: data });
    } catch (err) {
        console.error('Save screenshot error:', err);
        res.status(500).json({ error: err.message });
    }
});

// GET /api/screenshots  –  List authenticated user's screenshots
router.get('/', verifyToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const { page = 1, limit = 20, search } = req.query;
        const from = (page - 1) * limit;

        let query = supabaseAdmin
            .from('screenshots')
            .select('*', { count: 'exact' })
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .range(from, from + limit - 1);

        if (search) {
            query = query.ilike('title', `%${search}%`);
        }

        const { data, error, count } = await query;
        if (error) throw error;

        res.json({ screenshots: data, total: count, page: parseInt(page), limit: parseInt(limit) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/screenshots/:id
router.delete('/:id', verifyToken, async (req, res) => {
    try {
        const { error } = await supabaseAdmin
            .from('screenshots')
            .delete()
            .eq('id', req.params.id)
            .eq('user_id', req.user.id);
        if (error) throw error;
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
