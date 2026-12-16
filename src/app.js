// ToggleWear Mini: a LaunchDarkly sample in plain JavaScript.
//
// What to look for in this file:
//   1. Building a context                -> buildContext()
//   2. Starting the SDK with a context   -> start()
//   3. Listening for flag changes        -> start()
//   4. Reading flag values               -> showAnnouncement(), showEarlyAccess(), showProducts()
//   5. Switching to a different context  -> switchShopper()
//   6. Finding out why a flag has its value -> showFlags(), describeReason()
//   7. Sending a custom event            -> addToCart()

import { createClient } from '@launchdarkly/js-client-sdk';

// ---------------------------------------------------------------------------
// Sample data
// ---------------------------------------------------------------------------

// The people you can "shop as". The first one (Guest) starts selected.
const SHOPPERS = [
    { key: 'guest', name: 'Guest', role: 'shopper', tier: 'none', anonymous: true },
    { key: 'alex-rivera', name: 'Alex Rivera', role: 'shopper', tier: 'gold', anonymous: false },
    { key: 'diane-whitaker', name: 'Diane Whitaker', role: 'shopper', tier: 'platinum', anonymous: false },
    { key: 'megan-caldwell', name: 'Megan Caldwell', role: 'beta', tier: 'none', anonymous: false },
    { key: 'chris-donovan', name: 'Chris Donovan', role: 'developer', tier: 'none', anonymous: false },
];

// Prices are in whole US dollars.
const PRODUCTS = [
    { name: 'ToggleWear Hoodie', price: 68, image: 'hoodie.webp', earlyAccess: true },
    { name: 'ToggleWear Tee', price: 34, image: 'tee.webp', earlyAccess: true },
    { name: 'Bucket Hat', price: 34, image: 'bucket-hat.webp', earlyAccess: true },
    { name: 'Checkerboard Socks', price: 18, image: 'socks.webp', earlyAccess: true },
    { name: 'ToggleWear Cap', price: 32, image: 'cap.webp', earlyAccess: false },
    { name: 'Enamel Mug Set', price: 28, image: 'mugs.webp', earlyAccess: false },
    { name: 'Sticker Pack', price: 12, image: 'stickers.webp', earlyAccess: false },
    { name: 'Canvas Tote', price: 24, image: 'tote.webp', earlyAccess: false },
];

// What each value of the announcementOffer flag looks like on the page.
const ANNOUNCEMENTS = {
    'free-shipping': { text: 'Free shipping on swag orders over $75 USD', color: '#DDFF46' },
    'first-order-discount': { text: 'New customer, new perks: 10% off your first order. Use code WELCOME', color: '#3DD6F5' },
    'member-message': { text: 'Loyalty status: activated. Enjoy early access and member-only pricing.', color: '#405BFF' },
};

// ---------------------------------------------------------------------------
// LaunchDarkly
// ---------------------------------------------------------------------------

let ldClient;          // the LaunchDarkly client
let lastValues = {};   // the flag values we saw last, for the change log

// A context tells LaunchDarkly who a flag is being evaluated for.
// Targeting rules match on its attributes (here: role and tier).
function buildContext(shopper) {
    return {
        kind: 'user',
        key: shopper.key,
        name: shopper.name,
        anonymous: shopper.anonymous,
        role: shopper.role,
        tier: shopper.tier,
    };
}

async function start() {
    // The client-side ID comes from the .env file. Vite only gives the
    // browser the values whose names start with VITE_. The client-side ID
    // is not a secret, so it is safe to send to browsers.
    const clientSideId = import.meta.env.VITE_LD_CLIENT_KEY;
    if (!clientSideId) {
        const message = 'VITE_LD_CLIENT_KEY is not set. Add it to the .env file, or set it as an environment variable.';
        console.error(message);
        document.getElementById('announcement').textContent = message;
        return;
    }

    // Fill the "Shop as" menu. The first shopper (Guest) starts selected.
    const select = document.getElementById('shopper-select');
    for (const each of SHOPPERS) {
        select.add(new Option(each.name, each.key));
    }
    select.addEventListener('change', () => {
        switchShopper(SHOPPERS.find((each) => each.key === select.value));
    });

    // Create the client. It does nothing until start() is called, so
    // there is time to add the listeners first.
    // withReasons asks LaunchDarkly to also send the reason for each flag
    // value. The SDK leaves reasons out unless you ask.
    ldClient = createClient(clientSideId, buildContext(SHOPPERS[0]), {
        withReasons: true,
    });

    // Listen for flag changes. Each listener runs when someone changes that
    // flag in LaunchDarkly and the change affects the current context.
    // No page reload is needed.
    ldClient.on('change:announcementOffer', showAnnouncement);
    ldClient.on('change:earlyAccessDrop', showEarlyAccess);
    ldClient.on('change:memberPricing', showProducts);

    // This listener hears about every flag change. We use it for the log.
    ldClient.on('change', logChanges);

    // Start the SDK. It opens a streaming connection to LaunchDarkly, and
    // waits up to 5 seconds for the first set of flag values.
    const result = await ldClient.start({ timeout: 5 });
    if (result.status !== 'complete') {
        console.error('LaunchDarkly did not initialize. Using fallback values.', result.error || result.status);
    }

    showEverything();
}

// Tell LaunchDarkly we are now a different shopper. The SDK fetches the
// flag values for the new context, then we redraw the page.
async function switchShopper(shopper) {
    // Lock the menu until this switch finishes. Two switches at the same
    // time could finish in the wrong order and show the wrong shopper.
    const select = document.getElementById('shopper-select');
    select.disabled = true;

    // If LaunchDarkly cannot be reached, identify() does not complete. We
    // still redraw the page, and the flags use their fallback values.
    const result = await ldClient.identify(buildContext(shopper));
    if (result.status !== 'completed') {
        console.error('LaunchDarkly could not switch shoppers. Using fallback values.', result.error || result.status);
    }

    select.disabled = false;
    select.focus();
    showEverything();
}

function showEverything() {
    showAnnouncement();
    showEarlyAccess();
    showProducts();
    showContext();
}

// --- Flag: announcementOffer (string) ---------------------------------------

function showAnnouncement() {
    // The second argument is the fallback value, used when the flag does not
    // exist or LaunchDarkly cannot be reached.
    const offer = ldClient.stringVariation('announcementOffer', 'free-shipping');

    const announcement = ANNOUNCEMENTS[offer] || ANNOUNCEMENTS['free-shipping'];
    const bar = document.getElementById('announcement');
    bar.textContent = announcement.text;
    bar.style.background = announcement.color;
    bar.style.color = offer === 'member-message' ? '#FFFFFF' : '#191919';
    showFlags();
}

// --- Flag: earlyAccessDrop (boolean) ----------------------------------------

function showEarlyAccess() {
    const enabled = ldClient.boolVariation('earlyAccessDrop', false);

    document.getElementById('early-access').hidden = !enabled;
    showFlags();
}

// --- Flag: memberPricing (boolean) ------------------------------------------

function showProducts() {
    const memberPricing = ldClient.boolVariation('memberPricing', false);

    // Members pay 15% less.
    const products = PRODUCTS.map((product) => ({
        ...product,
        memberPrice: memberPricing ? Math.round(product.price * 0.85) : null,
    }));

    const earlyAccess = products.filter((product) => product.earlyAccess);
    document.getElementById('early-access-grid').innerHTML = earlyAccess.map(productCard).join('');
    document.getElementById('best-sellers-grid').innerHTML = products.map(productCard).join('');
    showFlags();
}

function productCard(product) {
    let price = `$${product.price} USD`;
    if (product.memberPrice !== null) {
        price = `<s>$${product.price}</s> $${product.memberPrice} USD <span class="badge">Member price</span>`;
    }
    return `
        <article class="card">
            <img src="/img/${product.image}" alt="${product.name}">
            <h3>${product.name}</h3>
            <p>${price}</p>
            <button type="button" data-product="${product.name}">Add to cart</button>
        </article>`;
}

// --- Custom event: add-to-cart ----------------------------------------------

// Send a custom event to LaunchDarkly for the current shopper. The second
// argument is extra data to keep with the event. Metrics count custom
// events, so you can measure what a flag change does.
function addToCart(product) {
    ldClient.track('add-to-cart', { product: product });

    const item = document.createElement('li');
    item.textContent = `${new Date().toLocaleTimeString()}  add-to-cart: ${product}`;
    document.getElementById('event-log').prepend(item);
}

// One listener for every "Add to cart" button, including buttons that are
// drawn later.
document.addEventListener('click', (event) => {
    if (event.target.dataset.product) {
        addToCart(event.target.dataset.product);
    }
});

// --- "What LaunchDarkly sees" panel -----------------------------------------

function showContext() {
    document.getElementById('context-view').textContent = JSON.stringify(ldClient.getContext(), null, 2);
}

function showFlags() {
    // stringVariation() and boolVariation() give only the value. The
    // "Detail" calls also give the reason for the value, such as which rule
    // matched.
    const announcementOffer = ldClient.stringVariationDetail('announcementOffer', 'free-shipping');
    const earlyAccessDrop = ldClient.boolVariationDetail('earlyAccessDrop', false);
    const memberPricing = ldClient.boolVariationDetail('memberPricing', false);

    const rows = [
        ['announcementOffer', announcementOffer.value, announcementOffer.reason],
        ['earlyAccessDrop', earlyAccessDrop.value, earlyAccessDrop.reason],
        ['memberPricing', memberPricing.value, memberPricing.reason],
    ];
    document.getElementById('flag-view').innerHTML = rows
        .map(([key, value, reason]) =>
            `<tr><td>${key}</td><td>${value}</td><td>Browser (JavaScript)</td><td>${describeReason(reason)}</td></tr>`)
        .join('');
}

// A reason looks like { kind: 'RULE_MATCH', ruleIndex: 0, ruleId: '...' }.
// The kinds you will see most are:
//   OFF          the flag is off
//   FALLTHROUGH  the flag is on, and no rule matched: the default rule
//   RULE_MATCH   a targeting rule matched
//   ERROR        the flag could not be evaluated, so you got the fallback
function describeReason(reason) {
    if (!reason) {
        return '';
    }
    if (reason.kind === 'RULE_MATCH') {
        return `RULE_MATCH (rule ${reason.ruleIndex + 1})`;
    }
    if (reason.kind === 'ERROR') {
        return `ERROR (${reason.errorKind})`;
    }
    return reason.kind;
}

// `changedKeys` is the list of flag keys that have new data.
function logChanges(context, changedKeys) {
    const values = ldClient.allFlags();
    const log = document.getElementById('change-log');
    const time = new Date().toLocaleTimeString();
    for (const key of changedKeys) {
        // The first value of a flag is not a change. A flag's settings can
        // also change without changing the value we get.
        const previous = lastValues[key];
        if (previous === undefined || values[key] === previous) {
            continue;
        }
        const item = document.createElement('li');
        item.textContent = `${time}  ${key}: ${previous} → ${values[key]}`;
        log.prepend(item);
    }
    lastValues = values;
}

start();
