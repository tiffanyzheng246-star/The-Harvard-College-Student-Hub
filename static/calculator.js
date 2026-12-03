// ============================================================
// calculator.js
// Order of the file: constants -> pure math -> reading the page
// -> showing results -> event handling -> startup
// ============================================================


// ---------- 1. CONSTANTS (change numbers here, nowhere else) ----------

// TODO: percentage-to-letter table. An array of objects, highest first,
// each with { minPercent, letter, points }.
// Decide your default cutoffs and label them as estimates on the page.
const GRADE_SCALE = [
    {minPercent: 93, letter: "A", points: 4.0}
];

// TODO: grade cap numbers from the official Harvard policy you
// confirmed (percentage, any fixed extra count, rounding rule).
const GRADE_CAP = {
    // TODO
};


// ---------- 2. PURE MATH (never touches the page) ----------
// Each function takes plain values and returns plain values.
// Test every one in the browser console before wiring it up.

// Input: earned, possible (numbers). Output: percentage, or null
// if possible is 0 or either value is missing/invalid.
function itemToPercent(earned, possible) {
    // TODO
}

// Input: array of item percentages (nulls = ungraded, skip them).
// Output: average percentage, or null if nothing is graded.
// Decide: average of percentages (your spec) vs. total points.
function categoryAverage(item) {
    // TODO
}

// Input: array of { average, weight } (one per category).
// Skip categories whose average is null.
// Output: { percent, weightGraded } where percent is divided by
// the weight actually graded, or percent: null if weightGraded is 0.
function courseGrade(categories) {
    // TODO
}

// Input: a percentage. Output: { letter, points } from GRADE_SCALE.
function percentToGrade(percent) {
    // TODO
}

// Input: array of { points, credits } (one per course).
// Output: weighted GPA, or null if total credits is 0.
function weightedGPA(courses) {
    // TODO
}

// Input: priorGPA, priorCredits, termGPA, termCredits.
// Output: new cumulative GPA. Handle priorCredits of 0.
function cumulativeGPA(priorGPA, priorCredits, termGPA, termCredits) {
    // TODO
}

// WHAT-IF (course).
// Input: categories (same shape as courseGrade), targetPercent.
// Output: the average the user needs on the remaining weight.
// Also decide how to report "impossible" (needed > 100) and
// "already secured" (needed <= 0). A small object like
// { needed, status } works well.
function neededScore(categories, targetPercent) {
    // TODO
}

// WHAT-IF (cumulative).
// Input: priorGPA, priorCredits, termCredits, targetGPA.
// Output: term GPA needed, plus a flag if it is above 4.0.
function neededTermGPA(priorGPA, priorCredits, termCredits, targetGPA) {
    // TODO
}

// GRADE CAP.
// Input: classSize. Output: max number of A-range grades,
// using GRADE_CAP. Test small, medium, and large classes.
function maxAGrades(classSize) {
    // TODO
}


// ---------- 3. READING THE PAGE ----------
// These take one element (a card, block, or row) and read inputs
// INSIDE it, using element.querySelector(".some-class").
// Remember: .value is text. Convert with parseFloat and
// treat blank/NaN as "not entered" (null).

// Input: an .item-row. Output: { earned, possible } (numbers or null).
function readItem(itemRow) {
    // TODO
}

// Input: a .category-block. Output: { name, weight, itemPercents }
// (use readItem and itemToPercent for each row inside).
function readCategory(categoryBlock) {
    // TODO
}

// Input: a .course-card. Output: { name, credits, categories }.
function readCourse(courseCard) {
    // TODO
}


// ---------- 4. ADDING AND REMOVING PIECES ----------

// Input: the id of a <template> and a parent element to add into.
// Output: the new element, so you can fill or focus it.
// Look up: template.content.cloneNode(true). The result is a
// fragment, so grab the element from it before appending.
function addFromTemplate(templateId, parent) {
    // TODO
}

// Decide: should a new course start with one category and one
// item already in it? Write helpers if so.
function addCourse() {
    // TODO
}

function addCategory(courseCard) {
    // TODO
}

function addItem(categoryBlock) {
    // TODO
}


// ---------- 5. SHOWING RESULTS ----------
// These write to the page and contain no math.
// Round with toFixed(2) HERE, not in the math functions.
// Show a friendly message for null results, never "NaN".

// Fills .course-percent, .course-weight-graded, .course-letter
// and each category's .category-average inside one course card.
function showCourseResults(courseCard, results) {
    // TODO
}

// Rebuilds #cumulative-course-summary from every course card
// (name, percent, letter, points, credits).
function refreshCumulativeSummary() {
    // TODO
}

// Fills .whatif-result in one course card.
function showCourseWhatIf(courseCard, result) {
    // TODO
}

// Fills #term-gpa-result and #cumulative-gpa-result.
function showCumulativeResults(termGPA, cumulative) {
    // TODO
}

// Fills #cumulative-whatif-result.
function showCumulativeWhatIf(result) {
    // TODO
}


// ---------- 6. BUTTON ACTIONS ----------
// Each one: read from the page -> call the math -> show results.

// Input: the .course-card the button is inside.
function handleCalculateCourse(courseCard) {
    // TODO: readCourse -> courseGrade -> percentToGrade -> show
    // Then call refreshCumulativeSummary().
}

function handleCourseWhatIf(courseCard) {
    // TODO
}

function handleCalculateCumulative() {
    // TODO: use the course data from the cards plus #prior-gpa
    // and #prior-credits
}

function handleCumulativeWhatIf() {
    // TODO
}


// ---------- 7. EVENT DELEGATION ----------
// ONE click listener on a stable parent (#courses-section or
// #course-list). Inside it, check which button was clicked with
// event.target.closest(".add-item") and so on, then find the
// card or block that button belongs to with .closest(...).
// Do this for: add-category, add-item, remove-item,
// remove-category, remove-course, calculate-course,
// calculate-whatif.
function handleCourseListClick(event) {
    // TODO
}

// Optional: a listener on "input" events to update each item's
// .item-percent live as the user types.
function handleItemInput(event) {
    // TODO
}


// ---------- 8. STARTUP ----------
// Attach the listeners that live on elements that already exist
// in the HTML: the Add course button, the cumulative buttons,
// the grade cap button, and the delegated listener from section 7.
// Then add one starting course so the page is not empty.
function init() {
    // TODO
}

init();