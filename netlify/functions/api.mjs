import { getStore } from '@netlify/blobs';
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';

const store = getStore('carzone-leads');
const headers = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store'
};

function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, ...extraHeaders }
  });
}

const secret = () => process.env.SESSION_SECRET || '';
function sign(value) {
  return createHmac('sha256', secret()).update(value).digest('hex');
}

function validSession(request) {
  if (!secret()) return false;
  const cookie = request.headers.get('cookie') || '';
  const token = cookie
    .split(';')
    .map(part => part.trim())
    .find(part => part.startsWith('cz_admin='))
    ?.slice('cz_admin='.length);

  if (!token) return false;
  const [expires, signature] = token.split('.');
  if (!expires || !signature || !/^\d+$/.test(expires) || Number(expires) < Date.now()) {
    return false;
  }

  const expected = sign(expires);
  const actualBuffer = Buffer.from(signature, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  if (actualBuffer.length !== expectedBuffer.length) return false;

  try {
    return timingSafeEqual(actualBuffer, expectedBuffer);
  } catch {
    return false;
  }
}

const safe = (value, max = 300) => String(value ?? '').trim().slice(0, max);
const validVisitorId = value => /^[a-zA-Z0-9-]{8,80}$/.test(value);

export default async function handler(request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...headers,
        'access-control-allow-origin': request.headers.get('origin') || '*',
        'access-control-allow-methods': 'POST, GET, OPTIONS',
        'access-control-allow-headers': 'content-type'
      }
    });
  }

  if (request.method !== 'POST') {
    return json(405, { error: 'Method not allowed. Use POST.' }, { allow: 'POST, OPTIONS' });
  }

  let data;
  try {
    data = await request.json();
  } catch {
    return json(400, { error: 'Invalid or missing JSON request body.' });
  }

  try {
    if (data.action === 'login') {
      if (!process.env.ADMIN_PASSWORD || !secret()) {
        return json(503, { error: 'Admin setup is incomplete. Set ADMIN_PASSWORD and SESSION_SECRET in Netlify.' });
      }
      if (safe(data.password, 200) !== process.env.ADMIN_PASSWORD) {
        return json(401, { error: 'Incorrect password.' });
      }
      const expires = String(Date.now() + 8 * 60 * 60 * 1000);
      return json(200, { ok: true }, {
        'set-cookie': `cz_admin=${expires}.${sign(expires)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`
      });
    }

    if (data.action === 'logout') {
      return json(200, { ok: true }, {
        'set-cookie': 'cz_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'
      });
    }

    if (data.action === 'event') {
      const visitorId = safe(data.visitorId, 80);
      if (!validVisitorId(visitorId)) return json(400, { error: 'Invalid visitor.' });

      const key = `visitor:${visitorId}`;
      const previous = await store.get(key, { type: 'json' }) || {
        visitorId,
        startedAt: new Date().toISOString(),
        events: []
      };
      const eventName = ['page_view', 'form_started', 'form_step', 'form_abandoned'].includes(data.event)
        ? data.event
        : 'page_view';

      previous.lastSeenAt = new Date().toISOString();
      previous.status = previous.status === 'submitted' ? 'submitted' : 'not_submitted';
      previous.vehicleInterest = safe(data.vehicleInterest, 100) || previous.vehicleInterest || '';
      previous.progress = Math.max(0, Math.min(100, Number(data.progress) || 0));
      previous.events = [...(previous.events || []).slice(-19), {
        event: eventName,
        at: new Date().toISOString()
      }];
      await store.setJSON(key, previous);
      return json(200, { ok: true });
    }

    if (data.action === 'submit') {
      const form = data.form || {};
      const required = ['fullName', 'phone', 'vehicleType', 'budget', 'netSalary', 'creditScore', 'purchaseTime'];
      if (required.some(key => !safe(form[key], 250))) {
        return json(400, { error: 'Please complete all required fields.' });
      }

      const phone = safe(form.phone, 30);
      if (!/^[+0-9 ()-]{8,20}$/.test(phone)) {
        return json(400, { error: 'Please enter a valid phone number.' });
      }

      const id = randomUUID();
      const qualified = form.netSalary === 'yes' && form.creditScore === 'yes';
      const lead = {
        id,
        createdAt: new Date().toISOString(),
        status: 'New',
        qualified,
        fullName: safe(form.fullName, 100),
        phone,
        email: safe(form.email, 150),
        vehicleType: safe(form.vehicleType, 100),
        preferredBrand: safe(form.preferredBrand, 100),
        budget: safe(form.budget, 80),
        netSalary: safe(form.netSalary, 20),
        creditScore: safe(form.creditScore, 20),
        employment: safe(form.employment, 80),
        purchaseTime: safe(form.purchaseTime, 80),
        tradeIn: safe(form.tradeIn, 10),
        notes: safe(form.notes, 500),
        source: 'CarZone website'
      };

      await store.setJSON(`lead:${id}`, lead);

      const visitorId = safe(data.visitorId, 80);
      if (validVisitorId(visitorId)) {
        const key = `visitor:${visitorId}`;
        const visitor = await store.get(key, { type: 'json' }) || {
          visitorId,
          startedAt: lead.createdAt,
          events: []
        };
        visitor.status = 'submitted';
        visitor.submittedAt = lead.createdAt;
        visitor.progress = 100;
        visitor.events = [...(visitor.events || []).slice(-19), {
          event: 'submitted',
          at: lead.createdAt
        }];
        await store.setJSON(key, visitor);
      }

      const lines = [
        'CARZONE WEBSITE ENQUIRY',
        `Name: ${lead.fullName}`,
        `Phone: ${lead.phone}`,
        `Email: ${lead.email || 'Not provided'}`,
        `Vehicle type: ${lead.vehicleType}`,
        `Preferred brand: ${lead.preferredBrand || 'Any brand'}`,
        `Budget: ${lead.budget}`,
        `Net salary R20,000+: ${lead.netSalary}`,
        `Credit score over 50: ${lead.creditScore}`,
        `Employment: ${lead.employment || 'Not provided'}`,
        `Buying timeframe: ${lead.purchaseTime}`,
        `Trade-in: ${lead.tradeIn || 'Not specified'}`,
        `Notes: ${lead.notes || 'None'}`,
        `Qualification: ${qualified ? 'Meets both stated screening answers' : 'Needs sales/finance team review'}`
      ].join('\n');

      return json(200, {
        ok: true,
        whatsappUrl: `https://wa.me/27630697050?text=${encodeURIComponent(lines)}`,
        leadId: id
      });
    }

    if (data.action === 'dashboard') {
      if (!validSession(request)) return json(401, { error: 'Please sign in again.' });

      const [leadList, visitorList] = await Promise.all([
        store.list({ prefix: 'lead:' }),
        store.list({ prefix: 'visitor:' })
      ]);
      const leads = await Promise.all((leadList.blobs || []).map(item => store.get(item.key, { type: 'json' })));
      const visitors = await Promise.all((visitorList.blobs || []).map(item => store.get(item.key, { type: 'json' })));
      leads.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      visitors.sort((a, b) => new Date(b.lastSeenAt || b.startedAt) - new Date(a.lastSeenAt || a.startedAt));

      return json(200, {
        leads,
        visitors,
        stats: {
          total: leads.length,
          qualified: leads.filter(item => item.qualified).length,
          notSubmitted: visitors.filter(item => item.status !== 'submitted').length,
          submittedVisitors: visitors.filter(item => item.status === 'submitted').length
        }
      });
    }

    if (data.action === 'updateLead') {
      if (!validSession(request)) return json(401, { error: 'Please sign in again.' });
      const id = safe(data.id, 80);
      const lead = await store.get(`lead:${id}`, { type: 'json' });
      if (!lead) return json(404, { error: 'Lead not found.' });
      lead.status = safe(data.status, 40);
      await store.setJSON(`lead:${id}`, lead);
      return json(200, { ok: true });
    }

    return json(400, { error: 'Unknown action.' });
  } catch (error) {
    console.error('CarZone API error:', error);
    return json(500, { error: 'The CarZone server could not complete this request. Check the Netlify function logs.' });
  }
}
