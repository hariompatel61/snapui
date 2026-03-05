const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../lib/supabase');
const { verifyToken } = require('../middleware/auth');

// GET /api/auth/me
router.get('/me', verifyToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const { data: profile } = await supabaseAdmin.from('users').select('*').eq('id', userId).single();
        const { data: subscription } = await supabaseAdmin.from('subscriptions').select('*').eq('user_id', userId).single();
        const { count: screenshotCount } = await supabaseAdmin.from('screenshots').select('id', { count: 'exact' }).eq('user_id', userId);

        res.json({
            user: { id: userId, email: req.user.email, ...profile },
            subscription: subscription || { plan: 'free' },
            usage: { screenshots: screenshotCount || 0 }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
