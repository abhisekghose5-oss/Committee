// ========================================
// GANESH PUJA COMMITTEE - ENHANCED JS
// Vakratunda Puja Committee, Punanga
// ========================================

const COMMITTEE_PHONE = "918328986832";
const UPI_ID = "8249481673@ybl";
let currentAmount = "501"; // Default matches the active button in HTML

// Add one entry per year. Times are in IST (+05:30).
// Dates verified against Drik Panchang.
const pujaDates = [
  "2026-09-14T11:00:00+05:30",
  "2027-09-04T11:00:00+05:30",
];

function getNextPujaDate() {
  const now = Date.now();
  return pujaDates
    .map((d) => new Date(d))
    .find((d) => d.getTime() > now) || null;
}

async function postJson(url, data) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Something went wrong. Please try again.');
  return body;
}

// Toast Notification
function showToast(message, type = "success") {
  const existing = document.querySelector(".toast-notification");
  if (existing) existing.remove();

  const isMobile = window.innerWidth <= 600;
  const toast = document.createElement("div");
  toast.className = "toast-notification";
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  toast.style.cssText = `
    position: fixed;
    top: 16px;
    ${isMobile ? "left: 16px; right: 16px; text-align: center;" : "right: 20px; max-width: 380px;"}
    background: ${type === "error" ? "linear-gradient(135deg, #c62828, #e53935)" : "linear-gradient(135deg, #003366, #0055a4)"};
    color: #fff;
    padding: 12px 18px;
    border-radius: 10px;
    border-left: 4px solid ${type === "error" ? "#ffcdd2" : "#ffcc00"};
    box-shadow: 0 10px 30px rgba(0,0,0,0.3);
    z-index: 10001;
    font-weight: 600;
    font-size: 0.95rem;
    transform: translateY(-140%);
    opacity: 0;
    transition: transform 0.25s ease, opacity 0.25s ease;
    word-break: break-word;
  `;
  toast.textContent = message;
  document.body.appendChild(toast);

  requestAnimationFrame(() => {
    toast.style.transform = "translateY(0)";
    toast.style.opacity = "1";
  });

  setTimeout(() => {
    toast.style.transform = "translateY(-140%)";
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Global Gallery Modal Functions
function openModal(img) {
  const modal = document.getElementById("imgModal");
  const modalImg = document.getElementById("modalImg");
  const caption = document.getElementById("caption");
  if (!modal || !modalImg) return;

  modal.style.display = "block";
  modalImg.src = img.src;
  if (caption) caption.textContent = img.alt || "Ganesh Puja Committee Gallery";
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeModal() {
  const modal = document.getElementById("imgModal");
  if (!modal) return;
  modal.style.display = "none";
  modal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

// Copy UPI ID
function copyUPI() {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(UPI_ID)
      .then(() => showToast(`✅ UPI ID copied: ${UPI_ID}`))
      .catch(() => fallbackCopyUPI());
  } else {
    fallbackCopyUPI();
  }
}

function fallbackCopyUPI() {
  const textArea = document.createElement("textarea");
  textArea.value = UPI_ID;
  textArea.style.position = "fixed";
  textArea.style.left = "-9999px";
  document.body.appendChild(textArea);
  textArea.select();
  try {
    document.execCommand("copy");
    showToast(`✅ UPI ID copied: ${UPI_ID}`);
  } catch (err) {
    showToast(`UPI ID: ${UPI_ID}`);
  }
  document.body.removeChild(textArea);
}

// Custom Amount Confirmation
function confirmCustomAmount() {
  const input = document.getElementById("customAmountInput");
  if (!input) return;

  const val = Number(input.value);
  if (Number.isInteger(val) && val >= 10 && val <= 100000) {
    currentAmount = val.toString();
    const customSection = document.getElementById("customInputSection");
    if (customSection) customSection.style.display = "none";

    document.querySelectorAll(".amt-btn").forEach((b) => b.classList.remove("active"));
    const customBtn = document.getElementById("customAmountBtn");
    if (customBtn) customBtn.classList.add("active");

    showToast(`✅ Custom amount set: ₹${currentAmount}`);
  } else {
    showToast("⚠️ Enter a whole-rupee amount between ₹10 and ₹100000.", "error");
    input.focus();
  }
}

// Open UPI Payment
function openUpiPayment(app, amount) {
  const payeeName = "Ganesh Puja Committee";
  const note = "Committee Puja Donation 2026";
  const encodedParams = `pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(payeeName)}&am=${encodeURIComponent(amount)}&cu=INR&tn=${encodeURIComponent(note)}`;

  const links = {
    phonepe: `phonepe://pay?${encodedParams}`,
    gpay: `tez://upi/pay?${encodedParams}`,
    paytm: `paytmmp://pay?${encodedParams}`,
  };

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const targetUrl = links[app] || `upi://pay?${encodedParams}`;

  if (isMobile) {
    showToast(`🔔 Opening ${app.toUpperCase()}...`);
    window.location.href = targetUrl;
  } else {
    showToast(`📱 On desktop? Scan the QR code or copy UPI ID (${UPI_ID}) to pay ₹${amount}.`);
  }
}

// Confetti Celebration
function celebrateDonation() {
  const colors = ["#ff6b35", "#ffcc00", "#0055a4", "#4caf50", "#e91e63"];
  for (let i = 0; i < 40; i++) {
    const confetti = document.createElement("div");
    const color = colors[Math.floor(Math.random() * colors.length)];
    confetti.style.cssText = `
      position: fixed;
      width: ${8 + Math.random() * 6}px;
      height: ${8 + Math.random() * 6}px;
      background: ${color};
      border-radius: ${Math.random() > 0.5 ? "50%" : "2px"};
      left: ${Math.random() * 100}vw;
      top: -15px;
      z-index: 10002;
      opacity: 0.9;
      pointer-events: none;
      animation: fallDown ${2.5 + Math.random() * 1.5}s linear forwards;
    `;
    document.body.appendChild(confetti);
    setTimeout(() => confetti.remove(), 4000);
  }
}

// Open / Close Confirmation Modal & Reset Form
function openConfirmSection() {
  const backdrop = document.getElementById("confirmBackdrop");
  if (!backdrop) return;
  backdrop.classList.add("is-open");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  const nameInput = document.getElementById("donorName");
  if (nameInput) nameInput.focus();
}

function closeConfirmSection() {
  const backdrop = document.getElementById("confirmBackdrop");
  if (!backdrop) return;
  backdrop.classList.remove("is-open");
  backdrop.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

// ========================================
// DOM READY INITIALIZATION
// ========================================
document.addEventListener("DOMContentLoaded", function () {
  // 1. Footer Year
  const yrEl = document.getElementById("yr");
  if (yrEl) yrEl.textContent = new Date().getFullYear();

  // 2. Countdown Timer (IST Timezone, automatically picks next upcoming date)
  const daysEl = document.getElementById("days");
  const hoursEl = document.getElementById("hours");
  const minutesEl = document.getElementById("minutes");
  const secondsEl = document.getElementById("seconds");
  const countdownEl = document.getElementById("countdown");
  const countdownHeadingEl = document.getElementById("countdownHeading");
  const countdownDateEl = document.getElementById("countdownDate");
  const istYearFmt = new Intl.DateTimeFormat("en-IN", { year: "numeric", timeZone: "Asia/Kolkata" });
  const istDateFmt = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  let countdownInterval = null;
  let lastTargetMs = null;

  function updateCountdown() {
    if (!countdownEl) return;

    const target = getNextPujaDate();

    if (!target) {
      // All listed dates have passed: show a neutral message, not the live celebration state
      countdownEl.classList.remove("countdown-celebration");
      countdownEl.textContent = "Thank you for celebrating with us! See you next year.";
      if (countdownHeadingEl) countdownHeadingEl.textContent = "⏰ Ganesh Chaturthi";
      if (countdownDateEl) countdownDateEl.textContent = "";
      if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
      }
      return;
    }

    if (target.getTime() !== lastTargetMs) {
      lastTargetMs = target.getTime();
      if (countdownHeadingEl) {
        countdownHeadingEl.textContent = `⏰ Ganesh Chaturthi ${istYearFmt.format(target)}`;
      }
      if (countdownDateEl) {
        countdownDateEl.textContent = istDateFmt.format(target);
      }
    }

    if (!daysEl || !hoursEl || !minutesEl || !secondsEl) return;

    const distance = target.getTime() - Date.now();
    const days = Math.floor(distance / (1000 * 60 * 60 * 24));
    const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((distance % (1000 * 60)) / 1000);

    daysEl.textContent = days.toString().padStart(2, "0");
    hoursEl.textContent = hours.toString().padStart(2, "0");
    minutesEl.textContent = minutes.toString().padStart(2, "0");
    secondsEl.textContent = seconds.toString().padStart(2, "0");
  }

  if (countdownEl) {
    updateCountdown();
    if (lastTargetMs !== null) {
      countdownInterval = setInterval(updateCountdown, 1000);
    }
  }

  // 3. Modal Keydown and Outside-click Listeners
  const modal = document.getElementById("imgModal");
  const confirmBackdrop = document.getElementById("confirmBackdrop");

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (modal && modal.style.display === "block") closeModal();
      if (confirmBackdrop && confirmBackdrop.classList.contains("is-open")) closeConfirmSection();
    }
  });

  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
  }

  if (confirmBackdrop) {
    confirmBackdrop.addEventListener("click", (e) => {
      if (e.target === confirmBackdrop) closeConfirmSection();
    });
  }

  const modalCloseBtn = document.querySelector(".modal .close");
  if (modalCloseBtn) {
    modalCloseBtn.addEventListener("click", closeModal);
  }

  // 3b. Keyboard Accessibility for Gallery Images
  document.querySelectorAll(".gallery img").forEach((img) => {
    img.setAttribute("tabindex", "0");
    img.setAttribute("role", "button");
    img.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openModal(img);
      }
    });
  });

  // 4. Back to Top Button (single throttled scroll listener)
  const toTop = document.getElementById("toTop");
  if (toTop) {
    let scrollScheduled = false;
    window.addEventListener("scroll", () => {
      if (scrollScheduled) return;
      scrollScheduled = true;
      requestAnimationFrame(() => {
        toTop.style.display = window.scrollY > 300 ? "block" : "none";
        scrollScheduled = false;
      });
    }, { passive: true });

    toTop.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // 5. Smooth Scroll Navigation
  document.querySelectorAll('nav a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", function (e) {
      const targetId = this.getAttribute("href");
      if (targetId && targetId !== "#") {
        const target = document.querySelector(targetId);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    });
  });

  // 6. Section Fade-in Animation on Scroll
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });

    document.querySelectorAll("main section").forEach((section) => {
      section.classList.add("fade-in");
      observer.observe(section);
    });
  }

  // 7. Donation Amount Buttons Handler (REGISTERED ONCE)
  document.querySelectorAll(".amt-btn").forEach((btn) => {
    btn.addEventListener("click", function () {
      const amount = this.dataset.amount;
      const customSection = document.getElementById("customInputSection");

      if (amount === "custom" || this.id === "customAmountBtn") {
        // Don't move .active here; confirmCustomAmount() marks Custom active once validated
        if (customSection) {
          customSection.style.display = "flex";
          const input = document.getElementById("customAmountInput");
          if (input) input.focus();
        }
      } else {
        document.querySelectorAll(".amt-btn").forEach((b) => b.classList.remove("active"));
        this.classList.add("active");
        if (customSection) customSection.style.display = "none";
        currentAmount = amount;
        showToast(`✅ Amount set: ₹${currentAmount}`);
      }
    });
  });

  // 8. UPI App Payment Buttons Handler (REGISTERED ONCE)
  document.querySelectorAll(".upi-btn").forEach((btn) => {
    btn.addEventListener("click", function () {
      const app = this.dataset.app;
      // Record donation intent without blocking the UPI deep link
      postJson("/api/donations", {
        status: "intent",
        name: "",
        amount: Number(currentAmount),
        upiRef: `${app} (intent)`,
      }).catch(() => {
        // Keep payment flow working even if the backend is unavailable
      });

      openUpiPayment(app, currentAmount);
    });
  });

  // 8b. Explicit Payment Confirmation Button (replaces 1500ms auto-popup)
  const openConfirmBtn = document.getElementById("openConfirmBtn");
  if (openConfirmBtn) {
    openConfirmBtn.addEventListener("click", openConfirmSection);
  }

  // 9. Close Confirmation Section Button Handler
  const closeConfirmBtn = document.getElementById("closeConfirmBtn");
  if (closeConfirmBtn) {
    closeConfirmBtn.addEventListener("click", closeConfirmSection);
  }

  // 10. WhatsApp / Donation Confirmation Form Submission Handler
  const whatsappForm = document.getElementById("whatsappForm");
  if (whatsappForm) {
    whatsappForm.addEventListener("submit", function (e) {
      e.preventDefault();

      const nameInput = document.getElementById("donorName");
      const upiRefInput = document.getElementById("donorUpiRef");
      const messageInput = document.getElementById("donormessage");
      const name = nameInput ? nameInput.value.trim() : "";
      const upiRef = upiRefInput ? upiRefInput.value.trim() : "";
      const message = messageInput ? messageInput.value.trim() : "";

      if (!name) {
        showToast("Please enter your name", "error");
        return;
      }

      postJson("/api/donations", {
        status: "claimed",
        name,
        amount: Number(currentAmount),
        upiRef,
        message,
      }).catch((err) => {
        showToast(err.message || "Could not save donation record.", "error");
      });

      const refLine = upiRef ? `\n*UPI Ref:* ${upiRef}` : "";
      const text = `🙏 *Ganesh Puja Donation 2026*\n*Name:* ${name}\n*Amount:* ₹${currentAmount}${refLine}\n*Message:* ${message || "Ganapati Bappa Morya!"}`;
      const whatsappURL = `https://wa.me/${COMMITTEE_PHONE}?text=${encodeURIComponent(text)}`;

      window.open(whatsappURL, "_blank");
      celebrateDonation();

      setTimeout(() => {
        whatsappForm.reset();
        closeConfirmSection();
        showToast("🙏 Thank you for your generous devotion & donation!");
      }, 1200);
    });
  }

  // 10b. Join Committee Form Submission Handler
  const joinForm = document.getElementById("joinForm");
  if (joinForm) {
    joinForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById("joinSubmit");
      const status = document.getElementById("joinStatus");
      const data = Object.fromEntries(new FormData(joinForm));

      if (submitBtn) submitBtn.disabled = true;
      if (status) {
        status.className = "";
        status.textContent = "Sending...";
      }

      try {
        await postJson("/api/join", {
          name: data.name,
          phone: data.phone,
          message: data.message,
        });
        joinForm.reset();
        if (status) {
          status.className = "status-success";
          status.textContent = "Thank you! The committee will contact you soon.";
        }
        showToast("Request received");
      } catch (err) {
        if (status) {
          status.className = "status-error";
          status.textContent = (err && err.message) || "Something went wrong. Please try again.";
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  // 11. Custom Amount Input Enter Key Support
  const customInput = document.getElementById("customAmountInput");
  if (customInput) {
    customInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        confirmCustomAmount();
      }
    });
  }

  // 12. Add Confetti Keyframe Style
  const animStyle = document.createElement("style");
  animStyle.textContent = `
    @keyframes fallDown {
      0% { transform: translateY(0) rotate(0deg); opacity: 1; }
      100% { transform: translateY(105vh) rotate(720deg); opacity: 0; }
    }
  `;
  document.head.appendChild(animStyle);
});
