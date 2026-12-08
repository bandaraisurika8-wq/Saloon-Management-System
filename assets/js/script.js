
"use strict";

/* =========================================
   01. GLOBAL VARIABLES
========================================= */

let services = [];
let servicesStatus = "loading";
let currentLanguage = "en";
let revealObserver = null;
let isSubmitting = false;
let bookingMessage = null;

const cards = document.querySelector("#cards");
const serviceSelect = document.querySelector("#service");
const bookingForm = document.querySelector("#booking-form");
const result = document.querySelector("#result");
const englishButton = document.querySelector("#en");
const sinhalaButton = document.querySelector("#si");

const submitButton = bookingForm.querySelector(
    'button[type="submit"]'
);

const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
);

/* =========================================
   02. LOAD SAVED LANGUAGE
========================================= */

try {
    const savedLanguage = localStorage.getItem(
        "salonLanguage"
    );

    if (savedLanguage === "si") {
        currentLanguage = "si";
    }
} catch (error) {
    console.log("Language storage is unavailable.");
}

/* =========================================
   03. TRANSLATION FUNCTION
========================================= */

function translate(english, sinhala) {
    return currentLanguage === "en"
        ?english 
        : sinhala;
}

/* =========================================
   04. SAVE ORIGINAL ENGLISH TEXT
========================================= */

const translatableElements = Array.from(
    document.querySelectorAll("[data-si]")
).map(element => ({
    element: element,
    english: element.textContent.trim(),
    sinhala: element.dataset.si
}));

/* =========================================
   05. LOAD SERVICES FROM MYSQL DATABASE
========================================= */

async function loadServices() {

    servicesStatus = "loading";
    renderServices();

    try {

        const response = await fetch(
            "api/get_services.php",
            {
                method: "GET",
                cache: "no-store"
            }
        );

        if (!response.ok) {
            throw new Error(
                "Unable to connect to services API."
            );
        }

        const data = await response.json();

        if (
            !data.success ||
            !Array.isArray(data.services)
        ) {
            throw new Error(
                "Unable to retrieve salon services."
            );
        }

        services = data.services
            .filter(service =>
                Number(service.is_active) === 1
            )
            .map(service => {

                const priceType = String(
                    service.price_type || ""
                ).toLowerCase();

                const contactPrice = [
                    "contact",
                    "contact_us",
                    "on_request",
                    "negotiable"
                ].includes(priceType);

                return {

                    id: String(service.service_id),

                    name: service.name_en,

                    sinhala:
                        service.name_si ||
                        service.name_en,

                    price:
                        service.price === null ||
                        service.price === "" ||
                        contactPrice
                            ? null
                            : Number(service.price),

                    variable: [
                        "starting_from",
                        "starting",
                        "from",
                        "variable"
                    ].includes(priceType),

                    image: service.image_path || "",

                    description:
                        service.description_en || "",

                    sinhalaDescription:
                        service.description_si ||
                        service.description_en ||
                        ""
                };
            });

        servicesStatus = "success";

        console.log(
            "Services loaded successfully:",
            services.length
        );

        renderServices();

    } catch (error) {

        console.error("Services API error:", error);

        services = [];
        servicesStatus = "error";

        renderServices();
    }
}

/* =========================================
   06. FORMAT SERVICE PRICES
========================================= */

function formatPrice(service) {

    if (
        service.price === null ||
        !Number.isFinite(service.price)
    ) {
        return translate(
            "Contact us for prices",
            "මිල දැන ගැනීමට අප අමතන්න"
        );
    }

    const amount = service.price.toLocaleString(
        "en-US",
        {
            maximumFractionDigits: 2
        }
    );

    if (currentLanguage === "si") {

        return service.variable
            ? `රු. ${amount} සිට`
            : `රු. ${amount}`;
    }

    return service.variable
        ? `From Rs. ${amount}`
        : `Rs. ${amount}`;
}

/* =========================================
   07. SERVICE IMAGE PATHS
========================================= */

const localServiceImages = {

    "Hair Cutting":
        "assets/images/hair-cutting.jpg",

    "Hair Coloring":
        "assets/images/hair-coloring.jpg",

    "Hair Perming":
        "assets/images/hair-perming.webp",

    "Hair Straightening":
        "assets/images/hair-straightening.webp",

    "Manicure":
        "assets/images/manicure.jpg",

    "Pedicure":
        "assets/images/pedicure.webp",

    "Eyebrow Plucking":
        "assets/images/eyebrow-plucking.jpg",

    "Clean Up":
        "assets/images/clean-up.jpg",

    "Normal Facial":
        "assets/images/normal-facial.jpg",

    "Gold Facial":
        "assets/images/gold-facial.jpg",

    "Bridal Dressing":
        "assets/images/birdal-dressing.jpg",

    "Normal Dressing":
        "assets/images/normal-dressing.jpg"
};

function setServiceImage(photo, service) {

    const imagePaths = [
        service.image,
        localServiceImages[service.name]
    ].filter(Boolean);

    const candidates = [...new Set(imagePaths)];

    function tryImage(index) {

        if (index >= candidates.length) {

            const icon = document.createElement("span");

            icon.textContent = "✧";

            photo.appendChild(icon);

            return;
        }

        let imageURL;

        try {

            imageURL = new URL(
                candidates[index],
                document.baseURI
            );

            if (
                imageURL.origin !== window.location.origin ||
                !["http:", "https:"].includes(imageURL.protocol)
            ) {
                tryImage(index + 1);
                return;
            }

        } catch (error) {

            tryImage(index + 1);
            return;
        }

        const image = new Image();

        image.onload = function () {

            photo.style.setProperty(
                "--photo",
                `url("${imageURL.href}")`
            );
        };

        image.onerror = function () {

            tryImage(index + 1);
        };

        image.src = imageURL.href;
    }

    tryImage(0);
}

/* =========================================
   08. UPDATE BOOKING BUTTON
========================================= */

function updateBookingButton() {

    const servicesAvailable =
        servicesStatus === "success" &&
        services.length > 0;

    submitButton.disabled =
        isSubmitting || !servicesAvailable;

    serviceSelect.disabled =
        isSubmitting || !servicesAvailable;

    submitButton.textContent = isSubmitting

        ? translate(
            "Submitting appointment...",
            "වෙන්කිරීම යවමින්..."
        )

        : translate(
            "Book appointment",
            "වේලාවක් වෙන්කර ගන්න"
        );

    bookingForm.setAttribute(
        "aria-busy",
        String(isSubmitting)
    );
}

/* =========================================
   09. GENERATE DYNAMIC SERVICE CARDS
========================================= */

function renderServices() {

    const previousSelection = serviceSelect.value;

    cards.querySelectorAll(".service").forEach(card => {
        revealObserver?.unobserve(card);
    });

    cards.replaceChildren();
    serviceSelect.replaceChildren();

    const defaultOption = new Option(

        translate(
            "Select a service",
            "සේවාවක් තෝරන්න"
        ),

        ""
    );

    serviceSelect.add(defaultOption);

    const servicesAvailable =
        servicesStatus === "success" &&
        services.length > 0;

    updateBookingButton();

    /* Loading and error messages */

    if (!servicesAvailable) {

        const message = document.createElement("p");

        message.setAttribute("role", "status");

        if (servicesStatus === "loading") {

            message.textContent = translate(
                "Loading salon services...",
                "සේවාවන් ලබා ගනිමින්..."
            );

        } else if (servicesStatus === "error") {

            message.textContent = translate(
                "Unable to load services. Please refresh the page.",
                "සේවාවන් ලබා ගැනීමට නොහැකි විය. පිටුව නැවත පූරණය කරන්න."
            );

        } else {

            message.textContent = translate(
                "No services are currently available.",
                "දැනට සේවාවන් නොමැත."
            );
        }

        cards.appendChild(message);

        return;
    }

    /* Generate service cards */

    services.forEach(service => {

        const serviceName = translate(
            service.name,
            service.sinhala
        );

        const contactPrice =
            service.price === null ||
            !Number.isFinite(service.price);

        /* Service card */

        const card = document.createElement("article");

        card.className = "service";

        card.dataset.service = service.name;
        card.dataset.serviceId = service.id;

        /* Service photograph */

        const photo = document.createElement("div");

        photo.className = "service-photo";

        photo.setAttribute("aria-hidden", "true");

        setServiceImage(photo, service);

        /* Service information */

        const body = document.createElement("div");

        body.className = "service-body";

        const title = document.createElement("h3");

        title.textContent = serviceName;

        const price = document.createElement("strong");

        price.textContent = formatPrice(service);

        const description = document.createElement("p");

        description.textContent = translate(
            service.description,
            service.sinhalaDescription
        );

        /* Prevent duplicate contact price captions */

        const duplicateDescriptions = [
            "contact us for pricing",
            "contact us for prices",
            "contact us for price",
            "contact for pricing",
            "මිල ගණන් දැන ගැනීමට අප අමතන්න",
            "මිල දැන ගැනීමට අප අමතන්න"
        ];

        const normalizedDescription =
            description.textContent
                .trim()
                .toLowerCase()
                .replace(/[.!]+$/, "");

        if (
            contactPrice &&
            duplicateDescriptions.includes(
                normalizedDescription
            )
        ) {
            description.textContent = "";
        }

        /* Service button */

        const link = document.createElement("a");

        link.className = "service-link";

        if (contactPrice) {

            link.href = "tel:+94770676829";

            link.textContent = translate(
                "Contact us →",
                "අප අමතන්න →"
            );

        } else {

            link.href = "#booking";

            link.textContent = translate(
                "Choose treatment →",
                "සේවාව තෝරන්න →"
            );

            link.addEventListener("click", function () {

                if (!isSubmitting) {
                    serviceSelect.value = service.id;
                }
            });
        }

        body.append(title, price);

        if (description.textContent.trim()) {
            body.appendChild(description);
        }

        body.appendChild(link);

        card.append(photo, body);

        cards.appendChild(card);

        /* Booking dropdown */

        const option = new Option(
            serviceName,
            service.id
        );

        serviceSelect.add(option);
    });

    /* Preserve selected service */

    serviceSelect.value = previousSelection;

    if (serviceSelect.selectedIndex === -1) {

        serviceSelect.selectedIndex = 0;
    }

    observeServiceCards();
}

/* =========================================
   10. ENGLISH AND SINHALA SWITCHER
========================================= */

function changeLanguage(language) {

    currentLanguage =
        language === "si" ? "si" : "en";

    document.documentElement.lang = currentLanguage;

    document.documentElement.setAttribute(
        "translate",
        "no"
    );

    document.title = translate(
        "Salon Shyami | Hair & Beauty",
        "සැලෝන් ශ්‍යාමි | හිසකෙස් හා රූපලාවණ්‍ය"
    );

    translatableElements.forEach(item => {

        item.element.textContent =
            currentLanguage === "si"
                ? item.sinhala
                : item.english;
    });

    englishButton?.setAttribute(
        "aria-pressed",
        String(currentLanguage === "en")
    );

    sinhalaButton?.setAttribute(
        "aria-pressed",
        String(currentLanguage === "si")
    );

    englishButton?.classList.toggle(
        "active",
        currentLanguage === "en"
    );

    sinhalaButton?.classList.toggle(
        "active",
        currentLanguage === "si"
    );

    try {

        localStorage.setItem(
            "salonLanguage",
            currentLanguage
        );

    } catch (error) {

        console.log(
            "Unable to save language preference."
        );
    }

    renderServices();

    renderBookingMessage();

    updateBookingButton();
}

englishButton?.addEventListener("click", function () {

    changeLanguage("en");
});

sinhalaButton?.addEventListener("click", function () {

    changeLanguage("si");
});

/* =========================================
   11. MOBILE NAVIGATION
========================================= */

const menu = document.querySelector("#menu");
const nav = document.querySelector("#nav");

menu?.addEventListener("click", function () {

    const isOpen = nav.classList.toggle("open");

    menu.setAttribute(
        "aria-expanded",
        String(isOpen)
    );
});

nav?.querySelectorAll("a").forEach(link => {

    link.addEventListener("click", function () {

        nav.classList.remove("open");

        menu.setAttribute(
            "aria-expanded",
            "false"
        );
    });
});

/* =========================================
   12. APPOINTMENT DATE VALIDATION
========================================= */

const dateInput = document.querySelector("#date");

function updateMinimumDate() {

    const todayDate = new Intl.DateTimeFormat(
        "en-CA",
        {
            timeZone: "Asia/Colombo",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }
    ).formatToParts(new Date());

    const parts = Object.fromEntries(
        todayDate.map(part => [
            part.type,
            part.value
        ])
    );

    dateInput.min =
        `${parts.year}-${parts.month}-${parts.day}`;
}

updateMinimumDate();

dateInput.addEventListener(
    "focus",
    updateMinimumDate
);

/* =========================================
   13. BOOKING STATUS MESSAGES
========================================= */

function showBookingMessage(
    type,
    english,
    sinhala
) {

    bookingMessage = {
        type,
        english,
        sinhala
    };

    renderBookingMessage();
}

function renderBookingMessage() {

    if (!bookingMessage) {

        result.textContent = "";

        return;
    }

    result.textContent = translate(
        bookingMessage.english,
        bookingMessage.sinhala
    );

    result.style.whiteSpace = "pre-line";
    result.style.marginTop = "15px";
    result.style.lineHeight = "1.8";

    if (bookingMessage.type === "success") {

        result.style.color = "#86efac";

    } else if (bookingMessage.type === "error") {

        result.style.color = "#fca5a5";

    } else {

        result.style.color = "#e4c478";
    }
}

/* =========================================
   14. REAL APPOINTMENT BOOKING
   CONNECT TO PHP AND MYSQL
========================================= */

bookingForm.addEventListener(
    "submit",
    async function (event) {

        event.preventDefault();

        /* Prevent repeated submissions */

        if (isSubmitting) {
            return;
        }

        bookingMessage = null;

        renderBookingMessage();

        const formData = new FormData(bookingForm);

        const customerName = String(
            formData.get("name") || ""
        ).trim();

        const customerPhone = String(
            formData.get("phone") || ""
        ).trim().replace(/[\s-]/g, "");

        const selectedService = String(
            formData.get("service") || ""
        );

        const selectedDate = String(
            formData.get("date") || ""
        );

        const selectedTime = String(
            formData.get("time") || ""
        );

        const notes = String(
            formData.get("notes") || ""
        ).trim();

        /* Validate customer name */

        if (
            customerName.length < 2 ||
            customerName.length > 150
        ) {

            showBookingMessage(
                "error",
                "Please enter a valid full name.",
                "කරුණාකර වලංගු සම්පූර්ණ නමක් ඇතුළත් කරන්න."
            );

            return;
        }

        /* Validate Sri Lankan phone number */

        const phonePattern =
            /^(?:0|\+94|94)[1-9][0-9]{8}$/;

        if (!phonePattern.test(customerPhone)) {

            showBookingMessage(
                "error",
                "Please enter a valid Sri Lankan phone number.",
                "කරුණාකර වලංගු ශ්‍රී ලාංකික දුරකථන අංකයක් ඇතුළත් කරන්න."
            );

            return;
        }

        /* Normalize phone number */

        let normalizedPhone = customerPhone;

        if (normalizedPhone.startsWith("+94")) {

            normalizedPhone =
                "0" + normalizedPhone.slice(3);

        } else if (normalizedPhone.startsWith("94")) {

            normalizedPhone =
                "0" + normalizedPhone.slice(2);
        }

        /* Validate selected service */

        const service = services.find(item =>

            item.id === selectedService
        );

        if (
            servicesStatus !== "success" ||
            !service
        ) {

            showBookingMessage(
                "error",
                "Please select a valid service.",
                "කරුණාකර වලංගු සේවාවක් තෝරන්න."
            );

            return;
        }

        /* Validate date */

        if (!selectedDate) {

            showBookingMessage(
                "error",
                "Please select an appointment date.",
                "කරුණාකර දිනයක් තෝරන්න."
            );

            return;
        }

        /* Validate opening hours */

        if (
            !selectedTime ||
            selectedTime < "08:00" ||
            selectedTime > "20:00"
        ) {

            showBookingMessage(
                "error",
                "Please select a time between 8:00 AM and 8:00 PM.",
                "කරුණාකර පෙ.ව. 8.00 සහ ප.ව. 8.00 අතර වේලාවක් තෝරන්න."
            );

            return;
        }

        /* Prevent past appointments
           Sri Lanka timezone */

        const appointmentDate = new Date(
            `${selectedDate}T${selectedTime}:00+05:30`
        );

        if (
            Number.isNaN(appointmentDate.getTime()) ||
            appointmentDate <= new Date()
        ) {

            showBookingMessage(
                "error",
                "Please select a future date and time.",
                "කරුණාකර ඉදිරි දිනයක් සහ වේලාවක් තෝරන්න."
            );

            return;
        }

        /* Prepare data for PHP API */

        const bookingData = new URLSearchParams();

        bookingData.set("name", customerName);

        bookingData.set("phone", normalizedPhone);

        bookingData.set("service", selectedService);

        bookingData.set("date", selectedDate);

        bookingData.set("time", selectedTime);

        bookingData.set("notes", notes);

        /* Start submitting */

        isSubmitting = true;

        updateBookingButton();

        showBookingMessage(
            "loading",
            "Please wait. Your appointment request is being submitted...",
            "කරුණාකර රැඳී සිටින්න. ඔබගේ වෙන්කිරීමේ ඉල්ලීම යවමින් පවතී..."
        );

        try {

            /* Send POST request to PHP */

            const response = await fetch(
                "api/book_appointment.php",
                {
                    method: "POST",
                    headers: {
                        "Content-Type":
                            "application/x-www-form-urlencoded; charset=UTF-8"
                    },
                    body: bookingData,
                    cache: "no-store"
                }
            );

            /* Read API response */

            const data = await response.json();

            console.log(
                "Booking API response:",
                data
            );

            /* Handle rejected bookings */

            if (
                !response.ok ||
                data.success !== true
            ) {

                showBookingMessage(
                    "error",
                    data.message ||
                        "Unable to submit your appointment. Please try again.",
                    "ඔබගේ වෙන්කිරීම යැවීමට නොහැකි විය. කරුණාකර තොරතුරු පරීක්ෂා කර නැවත උත්සාහ කරන්න."
                );

                return;
            }

            /* Confirm saved appointment */

            const appointment = data.appointment;

            if (!appointment?.appointment_id) {

                throw new Error(
                    "Appointment reference was not returned."
                );
            }

            const reference =
                appointment.appointment_id;

            const confirmedDate =
                appointment.appointment_date ||
                selectedDate;

            const confirmedTime = String(
                appointment.appointment_time ||
                selectedTime
            ).slice(0, 5);

            /* Show successful booking message */

            showBookingMessage(

                "success",

                `✓ Appointment request submitted successfully!\n\n` +
                `Reference number: #${reference}\n` +
                `Service: ${service.name}\n` +
                `Date: ${confirmedDate}\n` +
                `Time: ${confirmedTime}\n` +
                `Status: Pending\n\n` +
                `Salon Shyami will contact you to confirm your booking.`,

                `✓ ඔබගේ වෙන්කිරීමේ ඉල්ලීම සාර්ථකව යොමු කරන ලදී!\n\n` +
                `යොමු අංකය: #${reference}\n` +
                `සේවාව: ${service.sinhala}\n` +
                `දිනය: ${confirmedDate}\n` +
                `වේලාව: ${confirmedTime}\n` +
                `තත්ත්වය: තහවුරු කිරීමට නියමිතයි\n\n` +
                `ඔබගේ වෙන්කිරීම තහවුරු කිරීම සඳහා සැලෝන් ශ්‍යාමි ඔබ හා සම්බන්ධ වනු ඇත.`
            );

            /* Clear form after successful booking */

            bookingForm.reset();

            updateMinimumDate();

        } catch (error) {

            console.error(
                "Appointment booking error:",
                error
            );

            showBookingMessage(

                "error",

                "Unable to verify your booking. Please contact Salon Shyami before submitting again.",

                "ඔබගේ වෙන්කිරීම තහවුරු කර ගැනීමට නොහැකි විය. නැවත ඉල්ලීමක් යැවීමට පෙර සැලෝන් ශ්‍යාමි අමතන්න."
            );

        } finally {

            isSubmitting = false;

            updateBookingButton();
        }
    }
);

/* =========================================
   15. MAGICAL INTRODUCTION
========================================= */

const intro = document.querySelector("#intro");
const skip = document.querySelector("#skip");

let introClosing = false;
let introTimer;

function closeIntro() {

    if (
        !intro ||
        introClosing ||
        intro.hidden
    ) {
        return;
    }

    introClosing = true;

    clearTimeout(introTimer);

    if (skip) {
        skip.disabled = true;
    }

    function finishIntro() {

        intro.hidden = true;

        intro.classList.remove(
            "active",
            "magic-exit"
        );

        intro.setAttribute(
            "aria-hidden",
            "true"
        );

        document.querySelector(".brand")?.focus({
            preventScroll: true
        });
    }

    if (reducedMotion.matches) {

        finishIntro();

        return;
    }

    intro.classList.add(
        "active",
        "magic-exit"
    );

    const effects = document.createElement("div");

    effects.setAttribute(
        "aria-hidden",
        "true"
    );

    const flash = document.createElement("div");

    flash.className = "magic-flash";

    effects.append(flash);

    /* Magical transition particles */

    const particleCount =
        window.innerWidth < 768 ? 35 : 80;

    for (let i = 0; i < particleCount; i++) {

        const particle = document.createElement("span");

        particle.className = "transition-particle";

        particle.textContent =
            i % 4 === 0 ? "✦" : "•";

        const angle =
            Math.random() * Math.PI * 2;

        const distance =
            100 + Math.random() * 600;

        particle.style.setProperty(
            "--move-x",
            `${Math.cos(angle) * distance}px`
        );

        particle.style.setProperty(
            "--move-y",
            `${Math.sin(angle) * distance}px`
        );

        particle.style.fontSize =
            `${4 + Math.random() * 14}px`;

        effects.append(particle);
    }

    document.body.append(effects);

    document.body.classList.add("home-reveal");

    setTimeout(() => {

        finishIntro();

        effects.remove();

    }, 1200);
}

skip?.addEventListener(
    "click",
    closeIntro
);

document.addEventListener(
    "keydown",
    function (event) {

        if (event.key === "Escape") {

            closeIntro();
        }
    }
);

/* =========================================
   16. CREATE GOLDEN STARS
========================================= */

function createStars(container, count) {

    for (let i = 0; i < count; i++) {

        const star = document.createElement("i");

        star.className = "magic-star";

        star.textContent =
            i % 5 === 0 ? "✦" : "•";

        const x = Math.random() * 100;

        const y = Math.random() * 100;

        const size = 4 + Math.random() * 9;

        const duration = 5 + Math.random() * 8;

        const delay = -Math.random() * 12;

        star.style.setProperty(
            "--x",
            `${x}%`
        );

        star.style.setProperty(
            "--y",
            `${y}%`
        );

        star.style.setProperty(
            "--s",
            `${size}px`
        );

        star.style.setProperty(
            "--t",
            `${duration}s`
        );

        star.style.setProperty(
            "--d",
            `${delay}s`
        );

        container.appendChild(star);
    }
}

/* =========================================
   17. SHOW MAGICAL INTRODUCTION
========================================= */

if (intro && !reducedMotion.matches) {

    intro.hidden = false;

    intro.classList.add("active");

    intro.setAttribute(
        "aria-hidden",
        "false"
    );

    const introStars = document.querySelector(
        "#intro-stars"
    );

    if (introStars) {

        createStars(
            introStars,
            65
        );
    }

    introTimer = setTimeout(
        closeIntro,
        4100
    );
}

/* =========================================
   18. FLOATING BACKGROUND STARS
========================================= */

if (!reducedMotion.matches) {

    const sky = document.createElement("div");

    sky.className = "magic-sky";

    sky.setAttribute(
        "aria-hidden",
        "true"
    );

    const starCount =
        window.innerWidth < 700 ? 28 : 60;

    createStars(
        sky,
        starCount
    );

    document.body.appendChild(sky);
}

/* =========================================
   19. SCROLL REVEAL ANIMATIONS
========================================= */

function observeServiceCards() {

    if (!revealObserver) {
        return;
    }

    document.querySelectorAll(".service").forEach(card => {

        card.classList.add("reveal");

        revealObserver.observe(card);
    });
}

if (
    !reducedMotion.matches &&
    "IntersectionObserver" in window
) {

    revealObserver = new IntersectionObserver(

        entries => {

            entries.forEach(entry => {

                if (entry.isIntersecting) {

                    entry.target.classList.add(
                        "visible"
                    );

                    revealObserver.unobserve(
                        entry.target
                    );
                }
            });
        },

        {
            threshold: 0.08
        }
    );

    const animatedElements = document.querySelectorAll(

        ".about > *, " +
        ".heading, " +
        ".booking > *, " +
        ".contact-grid > div"
    );

    animatedElements.forEach(element => {

        element.classList.add("reveal");

        revealObserver.observe(element);
    });
}

/* =========================================
   20. GOLDEN SCROLL PROGRESS BAR
========================================= */

if (!reducedMotion.matches) {

    const progress = document.createElement("div");

    progress.className = "magic-progress";

    progress.setAttribute(
        "aria-hidden",
        "true"
    );

    document.body.appendChild(progress);

    let pending = false;

    function updateProgress() {

        const maxScroll =
            document.documentElement.scrollHeight -
            window.innerHeight;

        const percentage = maxScroll > 0

            ? Math.min(
                1,
                Math.max(
                    0,
                    window.scrollY / maxScroll
                )
            )

            : 0;

        progress.style.transform =
            `scaleX(${percentage})`;

        pending = false;
    }

    window.addEventListener(

        "scroll",

        function () {

            if (!pending) {

                pending = true;

                requestAnimationFrame(
                    updateProgress
                );
            }
        },

        {
            passive: true
        }
    );

    window.addEventListener(
        "resize",
        updateProgress
    );

    updateProgress();
}

/* =========================================
   21. INITIALIZE WEBSITE
========================================= */

changeLanguage(currentLanguage);

loadServices();

console.log(
    "Salon Shyami booking system initialized."
);
/* =========================================
   PHILOSOPHY CARD BACKGROUND IMAGES
========================================= */

function loadPhilosophyImages() {

    const features = document.querySelectorAll(
        ".philosophy-feature[data-image]"
    );

    features.forEach((feature) => {

        const imageName = feature.dataset.image.trim();

        if (!imageName) return;

        const imagePath = new URL(
            imageName,
            document.baseURI
        ).href;

        const image = new Image();

        image.onload = function () {

            feature.style.setProperty(
                "background-image",
                `linear-gradient(
                    to bottom,
                    rgba(0, 0, 0, 0.30),
                    rgba(0, 0, 0, 0.80)
                ), url("${imagePath}")`,
                "important"
            );

            feature.style.setProperty(
                "background-size",
                "cover",
                "important"
            );

            feature.style.setProperty(
                "background-position",
                "center",
                "important"
            );

            feature.style.setProperty(
                "background-repeat",
                "no-repeat",
                "important"
            );

            console.log("Image loaded:", imagePath);
        };

        image.onerror = function () {

            console.error("Image not found:", imagePath);

        };

        image.src = imagePath;

    });
}

/* Load images when the page is ready */

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        loadPhilosophyImages
    );

} else {

    loadPhilosophyImages();

}