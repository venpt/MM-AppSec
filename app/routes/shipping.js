import { Router } from "express";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import xpath from "xpath";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SHIPMENTS_FILE = path.join(__dirname, "../data/shipments.xml");

const BLOCKED_TAGS = new Set([
  "abbr","acronym","address","animate","animatemotion","animatetransform","applet","area",
  "article","aside","audio","b","base","bdi","bdo","big","blink","blockquote","body","br",
  "button","canvas","caption","center","cite","code","col","colgroup","command","content",
  "data","datalist","dd","del","details","dfn","dialog","dir","div","dl","dt","element",
  "em","embed","fieldset","figcaption","figure","font","footer","form","frame","frameset",
  "h1","head","header","hgroup","hr","html","i","iframe","image","img","input","ins","kbd",
  "keygen","label","legend","li","link","listing","main","map","mark","marquee","menu",
  "menuitem","meta","meter","multicol","nav","nextid","nobr","noembed","noframes","noscript",
  "object","ol","optgroup","option","output","p","param","picture","plaintext","pre",
  "progress","q","rb","rp","rt","rtc","ruby","s","samp","script","section","select",
  "shadow","slot","small","source","spacer","span","strike","strong","style","sub","summary",
  "sup","table","tbody","td","template","textarea","tfoot","th","thead","time","title","tr",
  "track","tt","u","ul","var","video","wbr","xmp","xss"
]);

const BLOCKED_EVENTS = new Set([
  "onafterprint","onanimationcancel","onanimationend","onanimationiteration","onanimationstart",
  "onauxclick","onbegin","onbeforecopy","onbeforecut","onbeforeinput","onbeforematch","onbeforepaste",
  "onbeforeprint","onbeforetoggle","onbeforeunload","onblur","oncancel","oncanplay",
  "oncanplaythrough","onchange","onclick","onclose","oncommand","oncontentvisibilityautostatechange",
  "oncontextmenu","oncopy","oncuechange","oncut","ondblclick","ondrag","ondragend","ondragenter",
  "ondragexit","ondragleave","ondragover","ondragstart","ondrop","ondurationchange",
  "onended","onerror","onfocus","onfocusin","onfocusout","onformdata","onfullscreenchange",
  "ongesturechange","ongestureend","ongesturestart","ongotpointercapture","onhashchange",
  "oninput","oninvalid","onkeydown","onkeypress","onkeyup","onload","onloadeddata",
  "onloadedmetadata","onloadstart","onlocation","onlostpointercapture","onmessage","onmousedown",
  "onmouseenter","onmouseleave","onmousemove","onmouseout","onmouseover","onmouseup",
  "onmousewheel","onmozfullscreenchange","onpagehide","onpagereveal","onpageshow","onpageswap",
  "onpaste","onpause","onplay","onplaying","onpointercancel","onpointerdown","onpointerenter",
  "onpointerleave","onpointermove","onpointerout","onpointerover","onpointerrawupdate",
  "onpointerup","onpopstate","onprogress","onpromptaction","onpromptdismiss","onratechange",
  "onrepeat","onreset","onresize","onscroll","onscrollend","onscrollsnapchange",
  "onscrollsnapchanging","onsearch","onsecuritypolicyviolation","onseeked","onseeking",
  "onselect","onselectionchange","onselectstart","onslotchange","onsubmit","onsuspend",
  "ontimeupdate","ontoggle","ontouchcancel","ontouchend","ontouchmove","ontouchstart",
  "ontransitioncancel","ontransitionend","ontransitionrun","ontransitionstart",
  "onunhandledrejection","onunload","onvalidationstatuschange","onvolumechange","onwaiting",
  "onwebkitanimationend","onwebkitanimationiteration","onwebkitanimationstart",
  "onwebkitfullscreenchange","onwebkitmouseforcechanged","onwebkitmouseforcedown",
  "onwebkitmouseforceup","onwebkitmouseforcewillbegin","onwebkitplaybacktargetavailabilitychanged",
  "onwebkitpresentationmodechanged","onwebkittransitionend","onwebkitwillrevealbottom","onwheel"
]);

function wafCheck(input) {
  for (const match of input.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)/g)) {
    if (BLOCKED_TAGS.has(match[1].toLowerCase())) return false;
  }
  for (const match of input.matchAll(/\b(on[a-zA-Z]+)\s*=/gi)) {
    if (BLOCKED_EVENTS.has(match[1].toLowerCase())) return false;
  }
  return true;
}

router.get("/tracking", (req, res) => {
  res.render("pages/tracking", { shipment: null, error: null, trackingNumber: "" });
});

router.get("/tracking/:trackingNumber", (req, res) => {
  const { trackingNumber } = req.params;

  if (!trackingNumber.startsWith("#MM")) {
    return res.render("pages/tracking", {
      shipment: null,
      error: "Invalid tracking ID format.",
      trackingNumber
    });
  }

  if (!wafCheck(trackingNumber)) {
    return res.status(400).render("pages/tracking", {
      shipment: null,
      error: "Potentially malicious input detected.",
      trackingNumber: ""
    });
  }

  try {
    const xmlContent = fs.readFileSync(SHIPMENTS_FILE, "utf-8");
    const doc = new DOMParser().parseFromString(xmlContent, "text/xml");

    const xpathQuery = `//shipment[tracking="${trackingNumber}"]`;
    const nodes = xpath.select(xpathQuery, doc);

    if (nodes.length === 0) {
      return res.render("pages/tracking", {
        shipment: null,
        error: `No shipment found for tracking number: ${trackingNumber}`,
        trackingNumber
      });
    }

    const shipmentNode = nodes[0];
    const shipment = {
      tracking: xpath.select("string(tracking)", shipmentNode),
      customer: xpath.select("string(customer)", shipmentNode),
      address: {
        street: xpath.select("string(address/street)", shipmentNode),
        city: xpath.select("string(address/city)", shipmentNode),
        state: xpath.select("string(address/state)", shipmentNode),
        postal: xpath.select("string(address/postal)", shipmentNode),
        country: xpath.select("string(address/country)", shipmentNode)
      },
      product: xpath.select("string(product)", shipmentNode),
      status: xpath.select("string(status)", shipmentNode),
      ordered: xpath.select("string(ordered)", shipmentNode),
      estimated: xpath.select("string(estimated)", shipmentNode)
    };

    res.render("pages/tracking", { shipment, error: null, trackingNumber });
  } catch (err) {
    console.error("Tracking lookup error");
    res.render("pages/tracking", {
      shipment: null,
      error: "No shipment found with that tracking number.",
      trackingNumber
    });
  }
});

export function generateTrackingNumber() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const segment = () => {
    let s = "";
    for (let i = 0; i < 5; i++) {
      s += chars[Math.floor(Math.random() * chars.length)];
    }
    return s;
  };
  return `#MM-${segment()}-${segment()}-${segment()}-${segment()}`;
}

export function addShipment(tracking, customer, product, address = {}) {
  const today = new Date();
  const ordered = today.toISOString().split("T")[0];

  const deliveryDays = Math.floor(Math.random() * 4) + 2;
  const estimatedDate = new Date(today);
  estimatedDate.setDate(estimatedDate.getDate() + deliveryDays);
  const estimated = estimatedDate.toISOString().split("T")[0];

  const xmlContent = fs.readFileSync(SHIPMENTS_FILE, "utf-8");
  const doc = new DOMParser().parseFromString(xmlContent, "text/xml");

  const shipmentsNode = xpath.select("//shipments", doc)[0];

  const newShipment = doc.createElement("shipment");

  const trackingEl = doc.createElement("tracking");
  trackingEl.appendChild(doc.createTextNode(tracking));
  newShipment.appendChild(trackingEl);

  const customerEl = doc.createElement("customer");
  customerEl.appendChild(doc.createTextNode(customer));
  newShipment.appendChild(customerEl);

  const addressEl = doc.createElement("address");

  const streetEl = doc.createElement("street");
  streetEl.appendChild(doc.createTextNode(address.street || ""));
  addressEl.appendChild(streetEl);

  const cityEl = doc.createElement("city");
  cityEl.appendChild(doc.createTextNode(address.city || ""));
  addressEl.appendChild(cityEl);

  const stateEl = doc.createElement("state");
  stateEl.appendChild(doc.createTextNode(address.state || ""));
  addressEl.appendChild(stateEl);

  const postalEl = doc.createElement("postal");
  postalEl.appendChild(doc.createTextNode(address.postal || ""));
  addressEl.appendChild(postalEl);

  const countryEl = doc.createElement("country");
  countryEl.appendChild(doc.createTextNode(address.country || ""));
  addressEl.appendChild(countryEl);

  newShipment.appendChild(addressEl);

  const productEl = doc.createElement("product");
  productEl.appendChild(doc.createTextNode(product));
  newShipment.appendChild(productEl);

  const statusEl = doc.createElement("status");
  statusEl.appendChild(doc.createTextNode("Processing"));
  newShipment.appendChild(statusEl);

  const orderedEl = doc.createElement("ordered");
  orderedEl.appendChild(doc.createTextNode(ordered));
  newShipment.appendChild(orderedEl);

  const estimatedEl = doc.createElement("estimated");
  estimatedEl.appendChild(doc.createTextNode(estimated));
  newShipment.appendChild(estimatedEl);

  shipmentsNode.appendChild(newShipment);

  const serializer = new XMLSerializer();
  fs.writeFileSync(SHIPMENTS_FILE, serializer.serializeToString(doc), "utf-8");
}

export default router;
