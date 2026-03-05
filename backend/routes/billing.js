const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { supabaseAdmin } = require('../lib/supabase');

const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const PLANS = {
    starter: { price: parseInt(process.env.PLAN_STARTER_PRICE || '5000'), name: 'Starter', screenshots: 2000 },
    pro: { price: parseInt(process.env.PLAN_PRO_PRICE || '20000'), name: 'Pro', screenshots: -1 },
    team: { price: parseInt(process.env.PLAN_TEAM_PRICE || '50000'), name: 'Team', screenshots: -1 },
};

// POST /api/billing/create-order
router.post('/create-order', async (req, res) => {
    try {
        const { plan, userId } = req.body;
        if (!plan || !PLANS[plan]) return res.status(400).json({ error: 'Invalid plan' });
        if (!userId) return res.status(400).json({ error: 'userId required' });

        const planData = PLANS[plan];
        const order = await razorpay.orders.create({
            amount: planData.price,
            currency: 'INR',
            receipt: `snapui_${plan}_${userId}_${Date.now()}`,
            notes: { plan, userId }
        });

        res.json({
            orderId: order.id,
            amount: order.amount,
            currency: order.currency,
            planName: planData.name,
            keyId: process.env.RAZORPAY_KEY_ID
        });
    } catch (err) {
        console.error('Create order error:', err);
        res.status(500).json({ error: err.message });
    }
});

// POST /api/billing/verify-payment
router.post('/verify-payment', async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan, userId } = req.body;

        const body = razorpay_order_id + '|' + razorpay_payment_id;
        const expectedSignature = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(body)
            .digest('hex');

        if (expectedSignature !== razorpay_signature) {
            return res.status(400).json({ error: 'Invalid payment signature' });
        }

        // Update subscription in database
        const validUntil = new Date();
        validUntil.setMonth(validUntil.getMonth() + 1);

        const { error } = await supabaseAdmin
            .from('subscriptions')
            .upsert({
                user_id: userId,
                plan,
                razorpay_payment_id,
                razorpay_order_id,
                valid_until: validUntil.toISOString(),
                updated_at: new Date().toISOString()
            }, { onConflict: 'user_id' });

        if (error) throw error;

        res.json({ success: true, plan, validUntil: validUntil.toISOString() });
    } catch (err) {
        console.error('Payment verify error:', err);
        res.status(500).json({ error: err.message });
    }
});

// POST /api/billing/webhook  (Razorpay webhook)
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    try {
        const signature = req.headers['x-razorpay-signature'];
        const expectedSig = crypto
            .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
            .update(req.body)
            .digest('hex');

        if (expectedSig !== signature) {
            return res.status(400).json({ error: 'Invalid webhook signature' });
        }

        const event = JSON.parse(req.body.toString());
        console.log('Razorpay webhook event:', event.event);

        if (event.event === 'payment.captured') {
            const notes = event.payload.payment.entity.notes;
            if (notes?.plan && notes?.userId) {
                const validUntil = new Date();
                validUntil.setMonth(validUntil.getMonth() + 1);

                await supabaseAdmin.from('subscriptions').upsert({
                    user_id: notes.userId,
                    plan: notes.plan,
                    valid_until: validUntil.toISOString(),
                    updated_at: new Date().toISOString()
                }, { onConflict: 'user_id' });
            }
        }

        res.json({ received: true });
    } catch (err) {
        console.error('Webhook error:', err);
        res.status(500).json({ error: err.message });
    }
});

// GET /api/billing/plans
router.get('/plans', (req, res) => {
    res.json({
        plans: [
            { id: 'free', name: 'Free', price: 0, currency: 'INR', screenshots: 500, features: ['Basic annotation', 'Public URLs'] },
            { id: 'starter', name: 'Starter', price: PLANS.starter.price, currency: 'INR', screenshots: 2000, features: ['Screen recording', 'Folders', 'Priority support'] },
            { id: 'pro', name: 'Pro', price: PLANS.pro.price, currency: 'INR', screenshots: -1, features: ['Unlimited screenshots', 'Private screenshots', 'AI bug reports'] },
            { id: 'team', name: 'Team', price: PLANS.team.price, currency: 'INR', screenshots: -1, features: ['Team workspaces', 'Shared bug reports', 'Integrations', 'Priority support'] },
        ]
    });
});

module.exports = router;
