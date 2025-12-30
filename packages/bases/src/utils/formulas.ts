import {
	add,
	differenceInDays,
	differenceInHours,
	differenceInMinutes,
	differenceInMonths,
	differenceInWeeks,
	differenceInYears,
	format as formatDate,
	formatDistanceToNow,
	isValid,
	parse,
	startOfDay,
	sub,
} from "date-fns";

import { type Expression, Parser, type Value } from "expr-eval";

// =============================================================================
// Type Definitions
// =============================================================================

/** File metadata properties available in formulas as `file.*` */
export type FileProperties = {
	/** File name without extension */
	name: string;
	/** Full file path */
	path: string;
	/** Folder path (directory containing the file) */
	folder: string;
	/** File size in bytes */
	size: number;
	/** Last modified timestamp */
	mtime: Date;
	/** Creation timestamp */
	ctime: Date;
	/** File extension */
	ext: string;
	/** Tags from frontmatter */
	tags: string[];
};

/** Represents a link object returned by link() function or asLink() method */
export interface FormulaLink {
	/** The text/display name of the link */
	text: string;
	/** The target path or URL */
	url: string;
	/** Flag to identify this as a link object */
	isLink: true;
}

/** Represents a note object returned by file() function */
export interface FormulaNoteRef {
	/** Note path/id */
	path: string;
	/** Note name */
	name: string;
	/** Note properties (frontmatter) */
	properties: Record<string, unknown>;
	/** File metadata */
	file: Partial<FileProperties>;
	/** Get link representation */
	asLink: () => FormulaLink;
}

/** Function type for resolving notes by ID or path */
export type NoteResolver = (id: string) => FormulaNoteRef | undefined;

/** Context object passed to formula evaluation */
export type FormulaContext = Record<string, unknown> & {
	file: Partial<FileProperties>;
	formula?: Record<string, string>;
	/** Reference to the note containing the embedded base (for `this.*` expressions) */
	this?: {
		file: Partial<FileProperties>;
		[key: string]: unknown;
	};
	/** Function to resolve notes by ID (for `file(id)` function) */
	noteResolver?: NoteResolver;
	/** Current note reference (for note.* access) */
	note?: {
		path: string;
		name: string;
		[key: string]: unknown;
	};
};

/** Error thrown when a formula evaluation fails */
export class FormulaError extends Error {
	constructor(
		message: string,
		public readonly formula: string,
		public readonly cause?: unknown,
	) {
		super(message);
		this.name = "FormulaError";
	}
}

/** Error thrown when a circular dependency is detected */
export class CircularDependencyError extends FormulaError {
	constructor(
		formula: string,
		public readonly cycle: string[],
	) {
		super(
			`Circular dependency detected: ${cycle.join(" → ")} → ${formula}`,
			formula,
		);
		this.name = "CircularDependencyError";
	}
}

// =============================================================================
// Duration Parsing
// =============================================================================

type DurationUnit = "y" | "M" | "w" | "d" | "h" | "m" | "s";

const DURATION_REGEX = /^(-?\d+(?:\.\d+)?)(y|M|w|d|h|m|s)$/;

const parseDuration = (
	str: string,
): { value: number; unit: DurationUnit } | null => {
	const match = str.match(DURATION_REGEX);
	if (!match) return null;

	const value = Number.parseFloat(match[1] as string);
	const unit = match[2] as DurationUnit;

	return { value, unit };
};

type DurationMap = {
	years?: number;
	months?: number;
	weeks?: number;
	days?: number;
	hours?: number;
	minutes?: number;
	seconds?: number;
};

const addDuration = (date: Date, value: number, unit: DurationUnit): Date => {
	const unitMap: Record<DurationUnit, keyof DurationMap> = {
		y: "years",
		M: "months",
		w: "weeks",
		d: "days",
		h: "hours",
		m: "minutes",
		s: "seconds",
	};

	return add(date, { [unitMap[unit]]: value });
};

const subtractDuration = (
	date: Date,
	value: number,
	unit: DurationUnit,
): Date => {
	const unitMap: Record<DurationUnit, keyof DurationMap> = {
		y: "years",
		M: "months",
		w: "weeks",
		d: "days",
		h: "hours",
		m: "minutes",
		s: "seconds",
	};

	return sub(date, { [unitMap[unit]]: value });
};

// =============================================================================
// Wrapper Classes for Method Chaining
// =============================================================================

/**
 * Wrapper class for strings that provides chainable methods.
 * This allows formulas like `file.name.lower()` to work.
 * Methods are bound to ensure proper `this` binding when called by expr-eval.
 */
class FormulaString {
	private readonly _value: string;

	constructor(value: string) {
		this._value = value;
		// Bind methods to ensure proper `this` context when expr-eval calls them
		this.contains = this.contains.bind(this);
		this.replace = this.replace.bind(this);
		this.replaceAll = this.replaceAll.bind(this);
		this.split = this.split.bind(this);
		this.lower = this.lower.bind(this);
		this.upper = this.upper.bind(this);
		this.title = this.title.bind(this);
		this.trim = this.trim.bind(this);
		this.startsWith = this.startsWith.bind(this);
		this.endsWith = this.endsWith.bind(this);
		this.substring = this.substring.bind(this);
		this.slice = this.slice.bind(this);
		this.charAt = this.charAt.bind(this);
		this.indexOf = this.indexOf.bind(this);
		this.lastIndexOf = this.lastIndexOf.bind(this);
		this.padStart = this.padStart.bind(this);
		this.padEnd = this.padEnd.bind(this);
		this.repeat = this.repeat.bind(this);
		this.match = this.match.bind(this);
		this.isEmpty = this.isEmpty.bind(this);
		this.isNotEmpty = this.isNotEmpty.bind(this);
		this.asLink = this.asLink.bind(this);
	}

	toString(): string {
		return this._value;
	}

	valueOf(): string {
		return this._value;
	}

	get length(): number {
		return this._value.length;
	}

	/** Check if string contains substring */
	contains(substring: string): boolean {
		return this._value.includes(String(substring));
	}

	/** Replace occurrences of search with replacement */
	replace(search: string | RegExp, replacement: string): FormulaString {
		return new FormulaString(this._value.replace(search, replacement));
	}

	/** Replace all occurrences of search with replacement */
	replaceAll(search: string | RegExp, replacement: string): FormulaString {
		return new FormulaString(this._value.replaceAll(search, replacement));
	}

	/** Split string by separator */
	split(separator: string): FormulaList {
		return new FormulaList(this._value.split(separator));
	}

	/** Convert to lowercase */
	lower(): FormulaString {
		return new FormulaString(this._value.toLowerCase());
	}

	/** Convert to uppercase */
	upper(): FormulaString {
		return new FormulaString(this._value.toUpperCase());
	}

	/** Convert to title case */
	title(): FormulaString {
		const result = this._value.replace(
			/\w\S*/g,
			(txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase(),
		);
		return new FormulaString(result);
	}

	/** Remove leading and trailing whitespace */
	trim(): FormulaString {
		return new FormulaString(this._value.trim());
	}

	/** Check if string starts with prefix */
	startsWith(prefix: string): boolean {
		return this._value.startsWith(String(prefix));
	}

	/** Check if string ends with suffix */
	endsWith(suffix: string): boolean {
		return this._value.endsWith(String(suffix));
	}

	/** Get substring */
	substring(start: number, end?: number): FormulaString {
		return new FormulaString(this._value.substring(start, end));
	}

	/** Get slice of string */
	slice(start: number, end?: number): FormulaString {
		return new FormulaString(this._value.slice(start, end));
	}

	/** Get character at index */
	charAt(index: number): FormulaString {
		return new FormulaString(this._value.charAt(index));
	}

	/** Get index of substring */
	indexOf(substring: string): number {
		return this._value.indexOf(String(substring));
	}

	/** Get last index of substring */
	lastIndexOf(substring: string): number {
		return this._value.lastIndexOf(String(substring));
	}

	/** Pad start of string */
	padStart(targetLength: number, padString = " "): FormulaString {
		return new FormulaString(this._value.padStart(targetLength, padString));
	}

	/** Pad end of string */
	padEnd(targetLength: number, padString = " "): FormulaString {
		return new FormulaString(this._value.padEnd(targetLength, padString));
	}

	/** Repeat string n times */
	repeat(count: number): FormulaString {
		return new FormulaString(this._value.repeat(count));
	}

	/** Test if string matches regex pattern */
	match(pattern: string | RegExp): boolean {
		const regex = typeof pattern === "string" ? new RegExp(pattern) : pattern;
		return regex.test(this._value);
	}

	/** Check if string is empty */
	isEmpty(): boolean {
		return this._value.length === 0;
	}

	/** Check if string is not empty */
	isNotEmpty(): boolean {
		return this._value.length > 0;
	}

	/** Convert path/string to link format for comparisons */
	asLink(): FormulaLink {
		// Extract just the filename without extension for display
		const parts = this._value.split("/");
		const fileName = parts[parts.length - 1] || this._value;
		const displayName = fileName.replace(/\.md$/, "");
		return {
			text: displayName,
			url: this._value,
			isLink: true as const,
		};
	}
}

/**
 * Wrapper class for numbers that provides chainable methods.
 * This allows formulas like `price.toFixed(2)` to work.
 * Methods are arrow functions to ensure proper `this` binding when called by expr-eval.
 */
class FormulaNumber {
	private readonly _value: number;

	constructor(value: number) {
		this._value = value;
		// Bind methods to ensure proper `this` context when expr-eval calls them
		this.round = this.round.bind(this);
		this.ceil = this.ceil.bind(this);
		this.floor = this.floor.bind(this);
		this.abs = this.abs.bind(this);
		this.toFixed = this.toFixed.bind(this);
		this.toPrecision = this.toPrecision.bind(this);
		this.toExponential = this.toExponential.bind(this);
		this.isFinite = this.isFinite.bind(this);
		this.isNaN = this.isNaN.bind(this);
		this.isInteger = this.isInteger.bind(this);
		this.sign = this.sign.bind(this);
		this.clamp = this.clamp.bind(this);
	}

	toString(): string {
		return String(this._value);
	}

	valueOf(): number {
		return this._value;
	}

	/** Round to nearest integer */
	round(): FormulaNumber {
		return new FormulaNumber(Math.round(this._value));
	}

	/** Round up */
	ceil(): FormulaNumber {
		return new FormulaNumber(Math.ceil(this._value));
	}

	/** Round down */
	floor(): FormulaNumber {
		return new FormulaNumber(Math.floor(this._value));
	}

	/** Absolute value */
	abs(): FormulaNumber {
		return new FormulaNumber(Math.abs(this._value));
	}

	/** Format with fixed decimal places */
	toFixed(digits: number): FormulaString {
		return new FormulaString(this._value.toFixed(digits));
	}

	/** Format with precision */
	toPrecision(precision: number): FormulaString {
		return new FormulaString(this._value.toPrecision(precision));
	}

	/** Convert to exponential notation */
	toExponential(fractionDigits?: number): FormulaString {
		return new FormulaString(this._value.toExponential(fractionDigits));
	}

	/** Check if number is finite */
	isFinite(): boolean {
		return Number.isFinite(this._value);
	}

	/** Check if number is NaN */
	isNaN(): boolean {
		return Number.isNaN(this._value);
	}

	/** Check if number is an integer */
	isInteger(): boolean {
		return Number.isInteger(this._value);
	}

	/** Get sign of number (-1, 0, or 1) */
	sign(): FormulaNumber {
		return new FormulaNumber(Math.sign(this._value));
	}

	/** Clamp value between min and max */
	clamp(min: number, max: number): FormulaNumber {
		return new FormulaNumber(Math.max(min, Math.min(max, this._value)));
	}
}

/**
 * Wrapper class for dates that provides chainable methods.
 * This allows formulas like `due_date.format("YYYY-MM-DD")` to work.
 * Methods are bound to ensure proper `this` binding when called by expr-eval.
 */
class FormulaDate {
	private readonly _value: Date;

	constructor(value: Date) {
		this._value = value;
		// Bind methods to ensure proper `this` context when expr-eval calls them
		this.toDate = this.toDate.bind(this);
		this.format = this.format.bind(this);
		this.relative = this.relative.bind(this);
		this.year = this.year.bind(this);
		this.month = this.month.bind(this);
		this.day = this.day.bind(this);
		this.weekday = this.weekday.bind(this);
		this.hour = this.hour.bind(this);
		this.minute = this.minute.bind(this);
		this.second = this.second.bind(this);
		this.millisecond = this.millisecond.bind(this);
		this.timestamp = this.timestamp.bind(this);
		this.startOfDay = this.startOfDay.bind(this);
		this.add = this.add.bind(this);
		this.subtract = this.subtract.bind(this);
		this.diffInDays = this.diffInDays.bind(this);
		this.diffInHours = this.diffInHours.bind(this);
		this.diffInMinutes = this.diffInMinutes.bind(this);
		this.diffInWeeks = this.diffInWeeks.bind(this);
		this.diffInMonths = this.diffInMonths.bind(this);
		this.diffInYears = this.diffInYears.bind(this);
		this.isBefore = this.isBefore.bind(this);
		this.isAfter = this.isAfter.bind(this);
		this.isSame = this.isSame.bind(this);
		this.isValid = this.isValid.bind(this);
	}

	toString(): string {
		return this._value.toISOString();
	}

	valueOf(): number {
		return this._value.getTime();
	}

	/** Get the underlying Date object */
	toDate(): Date {
		return new Date(this._value);
	}

	/** Format date using date-fns pattern */
	format(pattern: string): FormulaString {
		return new FormulaString(formatDate(this._value, pattern));
	}

	/** Get relative time string (e.g., "2 days ago") */
	relative(): FormulaString {
		return new FormulaString(
			formatDistanceToNow(this._value, { addSuffix: true }),
		);
	}

	/** Get year */
	year(): FormulaNumber {
		return new FormulaNumber(this._value.getFullYear());
	}

	/** Get month (1-12) */
	month(): FormulaNumber {
		return new FormulaNumber(this._value.getMonth() + 1);
	}

	/** Get day of month (1-31) */
	day(): FormulaNumber {
		return new FormulaNumber(this._value.getDate());
	}

	/** Get day of week (0-6, Sunday = 0) */
	weekday(): FormulaNumber {
		return new FormulaNumber(this._value.getDay());
	}

	/** Get hour (0-23) */
	hour(): FormulaNumber {
		return new FormulaNumber(this._value.getHours());
	}

	/** Get minute (0-59) */
	minute(): FormulaNumber {
		return new FormulaNumber(this._value.getMinutes());
	}

	/** Get second (0-59) */
	second(): FormulaNumber {
		return new FormulaNumber(this._value.getSeconds());
	}

	/** Get millisecond (0-999) */
	millisecond(): FormulaNumber {
		return new FormulaNumber(this._value.getMilliseconds());
	}

	/** Get timestamp */
	timestamp(): FormulaNumber {
		return new FormulaNumber(this._value.getTime());
	}

	/** Get start of day */
	startOfDay(): FormulaDate {
		return new FormulaDate(startOfDay(this._value));
	}

	/** Add duration to date */
	add(durationStr: string): FormulaDate {
		const duration = parseDuration(durationStr);
		if (!duration) {
			throw new FormulaError(
				`Invalid duration format: ${durationStr}`,
				durationStr,
			);
		}
		return new FormulaDate(
			addDuration(this._value, duration.value, duration.unit),
		);
	}

	/** Subtract duration from date */
	subtract(durationStr: string): FormulaDate {
		const duration = parseDuration(durationStr);
		if (!duration) {
			throw new FormulaError(
				`Invalid duration format: ${durationStr}`,
				durationStr,
			);
		}
		return new FormulaDate(
			subtractDuration(this._value, duration.value, duration.unit),
		);
	}

	/** Get difference in days */
	diffInDays(other: FormulaDate | Date): FormulaNumber {
		const otherDate = other instanceof FormulaDate ? other._value : other;
		return new FormulaNumber(differenceInDays(this._value, otherDate));
	}

	/** Get difference in hours */
	diffInHours(other: FormulaDate | Date): FormulaNumber {
		const otherDate = other instanceof FormulaDate ? other._value : other;
		return new FormulaNumber(differenceInHours(this._value, otherDate));
	}

	/** Get difference in minutes */
	diffInMinutes(other: FormulaDate | Date): FormulaNumber {
		const otherDate = other instanceof FormulaDate ? other._value : other;
		return new FormulaNumber(differenceInMinutes(this._value, otherDate));
	}

	/** Get difference in weeks */
	diffInWeeks(other: FormulaDate | Date): FormulaNumber {
		const otherDate = other instanceof FormulaDate ? other._value : other;
		return new FormulaNumber(differenceInWeeks(this._value, otherDate));
	}

	/** Get difference in months */
	diffInMonths(other: FormulaDate | Date): FormulaNumber {
		const otherDate = other instanceof FormulaDate ? other._value : other;
		return new FormulaNumber(differenceInMonths(this._value, otherDate));
	}

	/** Get difference in years */
	diffInYears(other: FormulaDate | Date): FormulaNumber {
		const otherDate = other instanceof FormulaDate ? other._value : other;
		return new FormulaNumber(differenceInYears(this._value, otherDate));
	}

	/** Check if date is before another date */
	isBefore(other: FormulaDate | Date): boolean {
		const otherDate = other instanceof FormulaDate ? other._value : other;
		return this._value < otherDate;
	}

	/** Check if date is after another date */
	isAfter(other: FormulaDate | Date): boolean {
		const otherDate = other instanceof FormulaDate ? other._value : other;
		return this._value > otherDate;
	}

	/** Check if date is the same as another date */
	isSame(other: FormulaDate | Date): boolean {
		const otherDate = other instanceof FormulaDate ? other._value : other;
		return this._value.getTime() === otherDate.getTime();
	}

	/** Check if date is valid */
	isValid(): boolean {
		return isValid(this._value);
	}
}

/**
 * Wrapper class for lists (arrays) that provides chainable methods.
 * This allows formulas like `tags.filter(t => t.contains("urgent"))` to work.
 * Methods are bound to ensure proper `this` binding when called by expr-eval.
 */
class FormulaList {
	private readonly _items: unknown[];

	constructor(items: unknown[]) {
		this._items = items;
		// Bind methods to ensure proper `this` context when expr-eval calls them
		this.toArray = this.toArray.bind(this);
		this.contains = this.contains.bind(this);
		this.includes = this.includes.bind(this);
		this.filter = this.filter.bind(this);
		this.map = this.map.bind(this);
		this.reduce = this.reduce.bind(this);
		this.sort = this.sort.bind(this);
		this.reverse = this.reverse.bind(this);
		this.join = this.join.bind(this);
		this.unique = this.unique.bind(this);
		this.first = this.first.bind(this);
		this.last = this.last.bind(this);
		this.at = this.at.bind(this);
		this.flat = this.flat.bind(this);
		this.some = this.some.bind(this);
		this.every = this.every.bind(this);
		this.find = this.find.bind(this);
		this.findIndex = this.findIndex.bind(this);
		this.indexOf = this.indexOf.bind(this);
		this.slice = this.slice.bind(this);
		this.concat = this.concat.bind(this);
		this.sum = this.sum.bind(this);
		this.avg = this.avg.bind(this);
		this.min = this.min.bind(this);
		this.max = this.max.bind(this);
		this.isEmpty = this.isEmpty.bind(this);
		this.isNotEmpty = this.isNotEmpty.bind(this);
	}

	toString(): string {
		return JSON.stringify(this._items);
	}

	valueOf(): unknown[] {
		return this._items;
	}

	/** Get array items */
	toArray(): unknown[] {
		return [...this._items];
	}

	get length(): number {
		return this._items.length;
	}

	/** Check if list contains value */
	contains(value: unknown): boolean {
		const searchValue = unwrapValue(value);
		return this._items.some((item) => unwrapValue(item) === searchValue);
	}

	/** Check if list includes value (alias for contains) */
	includes(value: unknown): boolean {
		return this.contains(value);
	}

	/** Filter list by predicate function */
	filter(predicate: (item: unknown, index: number) => boolean): FormulaList {
		return new FormulaList(
			this._items.filter((item, index) => predicate(wrapValue(item), index)),
		);
	}

	/** Map list by transform function */
	map(transform: (item: unknown, index: number) => unknown): FormulaList {
		return new FormulaList(
			this._items.map((item, index) =>
				unwrapValue(transform(wrapValue(item), index)),
			),
		);
	}

	/** Reduce list to single value */
	reduce(
		reducer: (accumulator: unknown, item: unknown, index: number) => unknown,
		initialValue: unknown,
	): unknown {
		return wrapValue(
			this._items.reduce(
				(acc, item, index) => reducer(acc, wrapValue(item), index),
				initialValue,
			),
		);
	}

	/** Sort list */
	sort(compareFn?: (a: unknown, b: unknown) => number): FormulaList {
		const sorted = [...this._items].sort((a, b) => {
			if (compareFn) {
				return compareFn(wrapValue(a), wrapValue(b));
			}
			const aVal = unwrapValue(a);
			const bVal = unwrapValue(b);
			if ((aVal as number) < (bVal as number)) return -1;
			if ((aVal as number) > (bVal as number)) return 1;
			return 0;
		});
		return new FormulaList(sorted);
	}

	/** Reverse list */
	reverse(): FormulaList {
		return new FormulaList([...this._items].reverse());
	}

	/** Join list into string */
	join(separator = ","): FormulaString {
		return new FormulaString(this._items.map(unwrapValue).join(separator));
	}

	/** Get unique values */
	unique(): FormulaList {
		const seen = new Set<unknown>();
		const result: unknown[] = [];
		for (const item of this._items) {
			const val = unwrapValue(item);
			if (!seen.has(val)) {
				seen.add(val);
				result.push(item);
			}
		}
		return new FormulaList(result);
	}

	/** Get first item */
	first(): unknown {
		return wrapValue(this._items[0]);
	}

	/** Get last item */
	last(): unknown {
		return wrapValue(this._items.at(-1));
	}

	/** Get item at index */
	at(index: number): unknown {
		return wrapValue(this._items.at(index));
	}

	/** Flatten nested arrays */
	flat(depth = 1): FormulaList {
		return new FormulaList(this._items.flat(depth));
	}

	/** Check if any item matches predicate */
	some(predicate: (item: unknown, index: number) => boolean): boolean {
		return this._items.some((item, index) => predicate(wrapValue(item), index));
	}

	/** Check if all items match predicate */
	every(predicate: (item: unknown, index: number) => boolean): boolean {
		return this._items.every((item, index) =>
			predicate(wrapValue(item), index),
		);
	}

	/** Find first item matching predicate */
	find(predicate: (item: unknown, index: number) => boolean): unknown {
		const found = this._items.find((item, index) =>
			predicate(wrapValue(item), index),
		);
		return wrapValue(found);
	}

	/** Find index of first item matching predicate */
	findIndex(predicate: (item: unknown, index: number) => boolean): number {
		return this._items.findIndex((item, index) =>
			predicate(wrapValue(item), index),
		);
	}

	/** Get index of value */
	indexOf(value: unknown): number {
		const searchValue = unwrapValue(value);
		return this._items.findIndex((item) => unwrapValue(item) === searchValue);
	}

	/** Slice list */
	slice(start?: number, end?: number): FormulaList {
		return new FormulaList(this._items.slice(start, end));
	}

	/** Concatenate lists */
	concat(...lists: (FormulaList | unknown[])[]): FormulaList {
		const arrays = lists.map((l) => (l instanceof FormulaList ? l._items : l));
		return new FormulaList(this._items.concat(...arrays));
	}

	/** Sum numeric values */
	sum(): FormulaNumber {
		const total = this._items.reduce((acc: number, item) => {
			const val = unwrapValue(item);
			const num =
				typeof val === "number" ? val : Number.parseFloat(String(val));
			return acc + (Number.isNaN(num) ? 0 : num);
		}, 0);
		return new FormulaNumber(total);
	}

	/** Get average of numeric values */
	avg(): FormulaNumber {
		if (this._items.length === 0) return new FormulaNumber(0);
		return new FormulaNumber(
			(unwrapValue(this.sum()) as number) / this._items.length,
		);
	}

	/** Get minimum value */
	min(): unknown {
		if (this._items.length === 0) return undefined;
		return wrapValue(
			this._items.reduce((min, item) => {
				const val = unwrapValue(item) as number;
				const minVal = unwrapValue(min) as number;
				return val < minVal ? item : min;
			}),
		);
	}

	/** Get maximum value */
	max(): unknown {
		if (this._items.length === 0) return undefined;
		return wrapValue(
			this._items.reduce((max, item) => {
				const val = unwrapValue(item) as number;
				const maxVal = unwrapValue(max) as number;
				return val > maxVal ? item : max;
			}),
		);
	}

	/** Check if list is empty */
	isEmpty(): boolean {
		return this._items.length === 0;
	}

	/** Check if list is not empty */
	isNotEmpty(): boolean {
		return this._items.length > 0;
	}
}

// =============================================================================
// Value Wrapping/Unwrapping
// =============================================================================

/**
 * Wrap a raw value in the appropriate Formula* wrapper class.
 * This enables method chaining on values.
 */
const wrapValue = (value: unknown): unknown => {
	if (value === null || value === undefined) {
		return value;
	}

	// Already wrapped
	if (
		value instanceof FormulaString ||
		value instanceof FormulaNumber ||
		value instanceof FormulaDate ||
		value instanceof FormulaList
	) {
		return value;
	}

	if (typeof value === "string") {
		return new FormulaString(value);
	}

	if (typeof value === "number") {
		return new FormulaNumber(value);
	}

	if (value instanceof Date) {
		return new FormulaDate(value);
	}

	if (Array.isArray(value)) {
		return new FormulaList(value);
	}

	// Objects and other types pass through
	return value;
};

/**
 * Unwrap a Formula* wrapper to get the raw value.
 */
const unwrapValue = (value: unknown): unknown => {
	if (value === null || value === undefined) {
		return value;
	}

	if (value instanceof FormulaString) {
		return value.valueOf();
	}

	if (value instanceof FormulaNumber) {
		return value.valueOf();
	}

	if (value instanceof FormulaDate) {
		return value.toDate();
	}

	if (value instanceof FormulaList) {
		return value.toArray();
	}

	return value;
};

/**
 * Parse a wikilink string (e.g., "[[target]]" or "[[target|alias]]") and extract the target.
 * Returns null if the string is not a wikilink.
 */
const parseWikilink = (str: string): string | null => {
	const match = str.match(/^\[\[([^\]]+)\]\]$/);
	if (!match || !match[1]) return null;

	const content = match[1];
	// Handle alias: [[target|alias]] -> extract target
	const pipeIndex = content.indexOf('|');
	if (pipeIndex >= 0) {
		return content.substring(0, pipeIndex).trim();
	}
	return content.trim();
};

/**
 * Check if a value is a link object (has isLink: true property).
 */
const isLinkObject = (value: unknown): value is FormulaLink => {
	return (
		typeof value === 'object' &&
		value !== null &&
		'isLink' in value &&
		(value as { isLink: unknown }).isLink === true
	);
};

// =============================================================================
// Global Functions
// =============================================================================

/**
 * Options for creating global functions
 */
interface GlobalFunctionsOptions {
	/** Function to resolve notes by ID (for `file(id)` function) */
	noteResolver?: NoteResolver;
}

/**
 * Create the global functions available in formulas.
 */
const createGlobalFunctions = (
	options: GlobalFunctionsOptions = {},
): Record<string, unknown> => ({
	// Conditional
	if: (condition: unknown, thenValue: unknown, elseValue: unknown) => {
		return condition ? thenValue : elseValue;
	},

	// Note/File access
	file: (id: unknown): FormulaNoteRef | undefined => {
		if (!options.noteResolver) {
			return undefined;
		}
		const idStr = String(unwrapValue(id));
		return options.noteResolver(idStr);
	},

	// Date/Time
	now: () => new FormulaDate(new Date()),
	today: () => new FormulaDate(startOfDay(new Date())),
	date: (value: unknown) => {
		// Handle null/undefined - return null so comparisons return false
		if (value === null || value === undefined) {
			return null;
		}
		if (value instanceof FormulaDate) {
			// Normalize to start of day for consistent comparisons
			return new FormulaDate(startOfDay(value.toDate()));
		}
		if (value instanceof Date) {
			// Normalize to start of day for consistent comparisons
			return new FormulaDate(startOfDay(value));
		}
		// Handle FormulaString wrapper
		if (value instanceof FormulaString) {
			const strValue = value.valueOf();
			// Handle empty string as null
			if (!strValue || strValue.trim() === "") {
				return null;
			}
			// Use parse with yyyy-MM-dd first for date-only strings
			// Use startOfDay(new Date()) as reference to ensure consistent parsing
			const referenceDate = startOfDay(new Date());
			let parsed = parse(strValue, "yyyy-MM-dd", referenceDate);
			if (!isValid(parsed)) {
				parsed = parse(strValue, "MM/dd/yyyy", referenceDate);
			}
			if (!isValid(parsed)) {
				// Fall back to Date constructor for ISO strings with time
				parsed = new Date(strValue);
			}
			if (!isValid(parsed)) {
				throw new FormulaError(`Invalid date value: ${strValue}`, strValue);
			}
			// Normalize to start of day for consistent comparisons
			return new FormulaDate(startOfDay(parsed));
		}
		if (typeof value === "string") {
			// Handle empty string as null
			if (!value || value.trim() === "") {
				return null;
			}
			// Use parse with yyyy-MM-dd first for date-only strings
			// Use startOfDay(new Date()) as reference to ensure consistent parsing
			const referenceDate = startOfDay(new Date());
			let parsed = parse(value, "yyyy-MM-dd", referenceDate);
			if (!isValid(parsed)) {
				parsed = parse(value, "MM/dd/yyyy", referenceDate);
			}
			if (!isValid(parsed)) {
				// Fall back to Date constructor for ISO strings with time
				parsed = new Date(value);
			}
			if (!isValid(parsed)) {
				throw new FormulaError(`Invalid date value: ${value}`, String(value));
			}
			// Normalize to start of day for consistent comparisons
			return new FormulaDate(startOfDay(parsed));
		}
		if (typeof value === "number") {
			return new FormulaDate(startOfDay(new Date(value)));
		}
		// Handle FormulaNumber wrapper
		if (value instanceof FormulaNumber) {
			return new FormulaDate(startOfDay(new Date(value.valueOf())));
		}
		// For any other type, return null instead of throwing
		return null;
	},
	time: () => new FormulaDate(new Date()),

	// Date arithmetic functions (alternative to operator overloading)
	addDuration: (date: unknown, durationStr: string) => {
		const d = unwrapValue(date);
		if (!(d instanceof Date) && !(date instanceof FormulaDate)) {
			throw new FormulaError(
				`Cannot add duration to non-date: ${date}`,
				String(date),
			);
		}
		const dateValue = d instanceof Date ? d : (date as FormulaDate).toDate();
		const duration = parseDuration(durationStr);
		if (!duration) {
			throw new FormulaError(
				`Invalid duration format: ${durationStr}`,
				durationStr,
			);
		}
		return new FormulaDate(
			addDuration(dateValue, duration.value, duration.unit),
		);
	},
	subDuration: (date: unknown, durationStr: string) => {
		const d = unwrapValue(date);
		if (!(d instanceof Date) && !(date instanceof FormulaDate)) {
			throw new FormulaError(
				`Cannot subtract duration from non-date: ${date}`,
				String(date),
			);
		}
		const dateValue = d instanceof Date ? d : (date as FormulaDate).toDate();
		const duration = parseDuration(durationStr);
		if (!duration) {
			throw new FormulaError(
				`Invalid duration format: ${durationStr}`,
				durationStr,
			);
		}
		return new FormulaDate(
			subtractDuration(dateValue, duration.value, duration.unit),
		);
	},

	// Math
	max: (...values: unknown[]) => {
		const nums = values.map((v) => {
			const unwrapped = unwrapValue(v);
			return typeof unwrapped === "number" ? unwrapped : Number(unwrapped);
		});
		return new FormulaNumber(Math.max(...nums));
	},
	min: (...values: unknown[]) => {
		const nums = values.map((v) => {
			const unwrapped = unwrapValue(v);
			return typeof unwrapped === "number" ? unwrapped : Number(unwrapped);
		});
		return new FormulaNumber(Math.min(...nums));
	},
	abs: (value: unknown) => {
		const num = unwrapValue(value);
		return new FormulaNumber(Math.abs(Number(num)));
	},
	round: (value: unknown, decimals = 0) => {
		const num = unwrapValue(value);
		const factor = 10 ** decimals;
		return new FormulaNumber(Math.round(Number(num) * factor) / factor);
	},
	ceil: (value: unknown) => {
		const num = unwrapValue(value);
		return new FormulaNumber(Math.ceil(Number(num)));
	},
	floor: (value: unknown) => {
		const num = unwrapValue(value);
		return new FormulaNumber(Math.floor(Number(num)));
	},
	sqrt: (value: unknown) => {
		const num = unwrapValue(value);
		return new FormulaNumber(Math.sqrt(Number(num)));
	},
	pow: (base: unknown, exponent: unknown) => {
		return new FormulaNumber(
			Number(unwrapValue(base)) ** Number(unwrapValue(exponent)),
		);
	},
	log: (value: unknown) => {
		const num = unwrapValue(value);
		return new FormulaNumber(Math.log(Number(num)));
	},
	log10: (value: unknown) => {
		const num = unwrapValue(value);
		return new FormulaNumber(Math.log10(Number(num)));
	},

	// String
	concat: (...values: unknown[]) => {
		return new FormulaString(
			values.map((v) => String(unwrapValue(v))).join(""),
		);
	},
	lower: (value: unknown) => {
		return new FormulaString(String(unwrapValue(value)).toLowerCase());
	},
	upper: (value: unknown) => {
		return new FormulaString(String(unwrapValue(value)).toUpperCase());
	},
	title: (value: unknown) => {
		const str = String(unwrapValue(value));
		return new FormulaString(
			str.replace(
				/\w\S*/g,
				(txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase(),
			),
		);
	},
	trim: (value: unknown) => {
		return new FormulaString(String(unwrapValue(value)).trim());
	},
	contains: (str: unknown, substring: unknown) => {
		return String(unwrapValue(str)).includes(String(unwrapValue(substring)));
	},
	replace: (str: unknown, search: unknown, replacement: unknown) => {
		return new FormulaString(
			String(unwrapValue(str)).replace(
				String(unwrapValue(search)),
				String(unwrapValue(replacement)),
			),
		);
	},
	split: (str: unknown, separator: unknown) => {
		return new FormulaList(
			String(unwrapValue(str)).split(String(unwrapValue(separator))),
		);
	},
	length: (value: unknown) => {
		const unwrapped = unwrapValue(value);
		if (typeof unwrapped === "string") {
			return new FormulaNumber(unwrapped.length);
		}
		if (Array.isArray(unwrapped)) {
			return new FormulaNumber(unwrapped.length);
		}
		return new FormulaNumber(0);
	},
	substring: (str: unknown, start: unknown, end?: unknown) => {
		const s = String(unwrapValue(str));
		const startIdx = Number(unwrapValue(start));
		const endIdx = end !== undefined ? Number(unwrapValue(end)) : undefined;
		return new FormulaString(s.substring(startIdx, endIdx));
	},

	// List
	list: (...items: unknown[]) => new FormulaList(items),
	join: (arr: unknown, separator = ",") => {
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return new FormulaString(
				unwrapped.map(unwrapValue).join(String(separator)),
			);
		}
		if (arr instanceof FormulaList) {
			return arr.join(String(separator));
		}
		return new FormulaString(String(unwrapped));
	},
	unique: (arr: unknown) => {
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return new FormulaList([...new Set(unwrapped)]);
		}
		if (arr instanceof FormulaList) {
			return arr.unique();
		}
		return new FormulaList([unwrapped]);
	},
	sort: (arr: unknown) => {
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return new FormulaList([...unwrapped].sort());
		}
		if (arr instanceof FormulaList) {
			return arr.sort();
		}
		return new FormulaList([unwrapped]);
	},
	reverse: (arr: unknown) => {
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return new FormulaList([...unwrapped].reverse());
		}
		if (arr instanceof FormulaList) {
			return arr.reverse();
		}
		return new FormulaList([unwrapped]);
	},
	first: (arr: unknown) => {
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return wrapValue(unwrapped[0]);
		}
		if (arr instanceof FormulaList) {
			return arr.first();
		}
		return arr;
	},
	last: (arr: unknown) => {
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return wrapValue(unwrapped.at(-1));
		}
		if (arr instanceof FormulaList) {
			return arr.last();
		}
		return arr;
	},
	sum: (arr: unknown) => {
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return new FormulaList(unwrapped).sum();
		}
		if (arr instanceof FormulaList) {
			return arr.sum();
		}
		const num = Number(unwrapped);
		return new FormulaNumber(Number.isNaN(num) ? 0 : num);
	},
	avg: (arr: unknown) => {
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return new FormulaList(unwrapped).avg();
		}
		if (arr instanceof FormulaList) {
			return arr.avg();
		}
		const num = Number(unwrapped);
		return new FormulaNumber(Number.isNaN(num) ? 0 : num);
	},
	count: (arr: unknown) => {
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return new FormulaNumber(unwrapped.length);
		}
		if (arr instanceof FormulaList) {
			return new FormulaNumber(arr.length);
		}
		return new FormulaNumber(1);
	},

	// Type checking
	isNull: (value: unknown) => value === null || value === undefined,
	isNumber: (value: unknown) => {
		const v = unwrapValue(value);
		return typeof v === "number" && !Number.isNaN(v);
	},
	isString: (value: unknown) => typeof unwrapValue(value) === "string",
	isDate: (value: unknown) =>
		unwrapValue(value) instanceof Date || value instanceof FormulaDate,
	isList: (value: unknown) =>
		Array.isArray(unwrapValue(value)) || value instanceof FormulaList,
	isBoolean: (value: unknown) => typeof unwrapValue(value) === "boolean",

	// Type conversion
	toNumber: (value: unknown) => {
		const v = unwrapValue(value);
		const num = Number(v);
		return new FormulaNumber(Number.isNaN(num) ? 0 : num);
	},
	toString: (value: unknown) => new FormulaString(String(unwrapValue(value))),
	toBoolean: (value: unknown) => Boolean(unwrapValue(value)),

	// Misc
	coalesce: (...values: unknown[]) => {
		for (const v of values) {
			const unwrapped = unwrapValue(v);
			if (unwrapped !== null && unwrapped !== undefined) {
				return wrapValue(unwrapped);
			}
		}
		return null;
	},
	default: (value: unknown, defaultValue: unknown) => {
		const v = unwrapValue(value);
		if (v === null || v === undefined || v === "") {
			return defaultValue;
		}
		return value;
	},
	empty: (value: unknown) => {
		const v = unwrapValue(value);
		if (v === null || v === undefined) return true;
		if (typeof v === "string") return v === "";
		if (Array.isArray(v)) return v.length === 0;
		return false;
	},

	// Link helper
	link: (text: unknown, url?: unknown) => {
		const textStr = String(unwrapValue(text));
		const urlStr = url ? String(unwrapValue(url)) : textStr;
		return { text: textStr, url: urlStr, isLink: true };
	},

	// Date formatting helper (as function)
	format: (date: unknown, pattern: string) => {
		const d = unwrapValue(date);
		if (d instanceof Date) {
			return new FormulaString(formatDate(d, pattern));
		}
		if (date instanceof FormulaDate) {
			return date.format(pattern);
		}
		throw new FormulaError(
			`Cannot format non-date value: ${date}`,
			String(date),
		);
	},

	// Relative time helper (as function)
	relative: (date: unknown) => {
		const d = unwrapValue(date);
		if (d instanceof Date) {
			return new FormulaString(formatDistanceToNow(d, { addSuffix: true }));
		}
		if (date instanceof FormulaDate) {
			return date.relative();
		}
		throw new FormulaError(
			`Cannot get relative time for non-date value: ${date}`,
			String(date),
		);
	},

	// Boolean constants
	true: true,
	false: false,

	// Math constants
	PI: Math.PI,
	E: Math.E,
});

// =============================================================================
// Custom Parser Setup
// =============================================================================

type ExprEvalParser = Parser & {
	binaryOps: Record<string, (a: unknown, b: unknown) => unknown>;
	unaryOps: Record<string, (a: unknown) => unknown>;
	functions: Record<string, (...args: unknown[]) => unknown>;
	consts: Record<string, unknown>;
};

/**
 * Create a parser with custom operators for date arithmetic.
 */
const createParser = (): ExprEvalParser => {
	const parser = new Parser({
		operators: {
			logical: true,
			comparison: true,
			concatenate: true, // Enables || operator (we override its behavior below)
			add: true,
			subtract: true,
			multiply: true,
			divide: true,
			remainder: true,
			power: true,
			factorial: false,
			conditional: true,
			assignment: false,
		},
	}) as ExprEvalParser;

	// Override + operator to handle date + duration and string concatenation
	const originalAdd = parser.binaryOps["+"];
	parser.binaryOps["+"] = (a: unknown, b: unknown) => {
		const aVal = unwrapValue(a);
		const bVal = unwrapValue(b);

		// Date + duration string
		if (
			(aVal instanceof Date || a instanceof FormulaDate) &&
			typeof bVal === "string"
		) {
			const date = aVal instanceof Date ? aVal : (a as FormulaDate).toDate();
			const duration = parseDuration(bVal);
			if (duration) {
				return new FormulaDate(
					addDuration(date, duration.value, duration.unit),
				);
			}
		}

		// String concatenation for wrapped strings
		if (
			typeof aVal === "string" ||
			typeof bVal === "string" ||
			a instanceof FormulaString ||
			b instanceof FormulaString
		) {
			return new FormulaString(String(unwrapValue(a)) + String(unwrapValue(b)));
		}

		// Default numeric addition
		if (originalAdd) {
			return originalAdd(
				typeof aVal === "number" ? aVal : Number(aVal),
				typeof bVal === "number" ? bVal : Number(bVal),
			);
		}

		return (
			(typeof aVal === "number" ? aVal : Number(aVal)) +
			(typeof bVal === "number" ? bVal : Number(bVal))
		);
	};

	// Override - operator to handle date - duration
	const originalSubtract = parser.binaryOps["-"];
	parser.binaryOps["-"] = (a: unknown, b: unknown) => {
		const aVal = unwrapValue(a);
		const bVal = unwrapValue(b);

		// Date - duration string
		if (
			(aVal instanceof Date || a instanceof FormulaDate) &&
			typeof bVal === "string"
		) {
			const date = aVal instanceof Date ? aVal : (a as FormulaDate).toDate();
			const duration = parseDuration(bVal);
			if (duration) {
				return new FormulaDate(
					subtractDuration(date, duration.value, duration.unit),
				);
			}
		}

		// Date - Date = difference in milliseconds
		if (
			(aVal instanceof Date || a instanceof FormulaDate) &&
			(bVal instanceof Date || b instanceof FormulaDate)
		) {
			const dateA = aVal instanceof Date ? aVal : (a as FormulaDate).toDate();
			const dateB = bVal instanceof Date ? bVal : (b as FormulaDate).toDate();
			return new FormulaNumber(dateA.getTime() - dateB.getTime());
		}

		// Default numeric subtraction
		if (originalSubtract) {
			return originalSubtract(
				typeof aVal === "number" ? aVal : Number(aVal),
				typeof bVal === "number" ? bVal : Number(bVal),
			);
		}

		return (
			(typeof aVal === "number" ? aVal : Number(aVal)) -
			(typeof bVal === "number" ? bVal : Number(bVal))
		);
	};

	// Override comparison operators to handle wrapped values
	const createComparison = (
		op: (a: number | string | boolean, b: number | string | boolean) => boolean,
	) => {
		return (a: unknown, b: unknown) => {
			let aVal = unwrapValue(a) as number | string | boolean | Date | null | undefined;
			let bVal = unwrapValue(b) as number | string | boolean | Date | null | undefined;

			// Handle null/undefined - comparisons with null/undefined return false
			if (aVal === null || aVal === undefined || bVal === null || bVal === undefined) {
				return false;
			}

			// Handle Date comparisons
			if (aVal instanceof Date) aVal = aVal.getTime();
			if (bVal instanceof Date) bVal = bVal.getTime();

			return op(
				aVal as number | string | boolean,
				bVal as number | string | boolean,
			);
		};
	};

	// Override == operator to handle link comparisons with wikilinks
	parser.binaryOps["=="] = (a: unknown, b: unknown) => {
		const aUnwrapped = unwrapValue(a);
		const bUnwrapped = unwrapValue(b);

		// Handle null/undefined comparisons - return false instead of undefined
		// This allows formulas like `date(undefined_field) == date(today())` to return false
		if (aUnwrapped === null || aUnwrapped === undefined) {
			// null == null should be true, null == something should be false
			return bUnwrapped === null || bUnwrapped === undefined;
		}
		if (bUnwrapped === null || bUnwrapped === undefined) {
			return false;
		}

		// Handle link object comparisons
		const aIsLink = isLinkObject(aUnwrapped);
		const bIsLink = isLinkObject(bUnwrapped);

		// If both are link objects, compare their text or url
		if (aIsLink && bIsLink) {
			const aLink = aUnwrapped as FormulaLink;
			const bLink = bUnwrapped as FormulaLink;
			return aLink.text === bLink.text || aLink.url === bLink.url;
		}

		// If one is a link object and the other is a string, check if string is a wikilink
		if (aIsLink && typeof bUnwrapped === 'string') {
			const aLink = aUnwrapped as FormulaLink;
			const wikilinkTarget = parseWikilink(bUnwrapped);
			if (wikilinkTarget !== null) {
				// Compare wikilink target with link text or url
				return aLink.text === wikilinkTarget || aLink.url === wikilinkTarget;
			}
		}

		if (bIsLink && typeof aUnwrapped === 'string') {
			const bLink = bUnwrapped as FormulaLink;
			const wikilinkTarget = parseWikilink(aUnwrapped);
			if (wikilinkTarget !== null) {
				// Compare wikilink target with link text or url
				return bLink.text === wikilinkTarget || bLink.url === wikilinkTarget;
			}
		}

		// Fall back to standard comparison
		return createComparison((a, b) => a === b)(a, b);
	};

	// Store reference to == operator for != to use
	const equalsOp = parser.binaryOps["=="];

	// Override != operator to handle link comparisons with wikilinks
	parser.binaryOps["!="] = (a: unknown, b: unknown) => {
		if (!equalsOp) {
			return createComparison((a, b) => a !== b)(a, b);
		}
		return !equalsOp(a, b);
	};
	parser.binaryOps["<"] = createComparison((a, b) => a < b);
	parser.binaryOps[">"] = createComparison((a, b) => a > b);
	parser.binaryOps["<="] = createComparison((a, b) => a <= b);
	parser.binaryOps[">="] = createComparison((a, b) => a >= b);

	// Override || operator to be logical OR instead of string concatenation
	parser.binaryOps["||"] = (a: unknown, b: unknown) => {
		// Treat as logical OR, not string concatenation
		return Boolean(a) || Boolean(b);
	};

	// Override length unary operator to handle wrapped types
	parser.unaryOps.length = (a: unknown) => {
		const val = unwrapValue(a);
		if (typeof val === "string") {
			return val.length;
		}
		if (Array.isArray(val)) {
			return val.length;
		}
		if (a instanceof FormulaString) {
			return a.length;
		}
		if (a instanceof FormulaList) {
			return a.length;
		}
		return 0;
	};

	// Override built-in functions with our implementations
	const globalFunctions = createGlobalFunctions();

	// Override join to use our implementation
	parser.functions.join = globalFunctions.join as (
		...args: unknown[]
	) => unknown;

	// Override filter to use our implementation (expr-eval's built-in doesn't work with our types)
	parser.functions.filter = (arr: unknown, predicate: unknown): unknown => {
		const pred = predicate as (item: unknown) => boolean;
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return new FormulaList(unwrapped.filter((item) => pred(wrapValue(item))));
		}
		if (arr instanceof FormulaList) {
			return arr.filter((item) => pred(item));
		}
		return new FormulaList([]);
	};

	// Override map
	parser.functions.map = (arr: unknown, transform: unknown): unknown => {
		const trans = transform as (item: unknown) => unknown;
		const unwrapped = unwrapValue(arr);
		if (Array.isArray(unwrapped)) {
			return new FormulaList(
				unwrapped.map((item) => unwrapValue(trans(wrapValue(item)))),
			);
		}
		if (arr instanceof FormulaList) {
			return arr.map((item) => trans(item));
		}
		return new FormulaList([]);
	};

	return parser;
};

// =============================================================================
// Context Building
// =============================================================================

/**
 * Build evaluation context from FormulaContext.
 * Wraps values and sets up property access.
 * Uses a Proxy to return null for undefined variables instead of throwing errors.
 */
const buildEvaluationContext = (
	context: FormulaContext,
	formulas: Record<string, string>,
	evaluationStack: string[],
): Record<string, unknown> => {
	const baseContext: Record<string, unknown> = {};

	// Add global functions with noteResolver if available
	const globalFunctions = createGlobalFunctions({
		noteResolver: context.noteResolver,
	});
	Object.assign(baseContext, globalFunctions);

	// Wrap and add all context properties
	for (const [key, value] of Object.entries(context)) {
		if (key === "file" || key === "formula" || key === "this" || key === "noteResolver" || key === "note") {
			continue; // Handle separately
		}
		baseContext[key] = wrapValue(value);
	}

	// Create a Proxy that returns null for undefined properties
	// This allows formulas like date(undefined_field) to work without throwing
	const evaluationContext = new Proxy(baseContext, {
		get(target, prop) {
			if (prop in target) {
				return target[prop as string];
			}
			// Return null for undefined properties so date() and comparisons work
			return null;
		},
		has(target, prop) {
			// Always return true so expr-eval doesn't throw "undefined variable" errors
			return true;
		},
	});

	// Build file object with wrapped properties and asLink method
	if (context.file) {
		const fileObj: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(context.file)) {
			fileObj[key] = wrapValue(value);
		}
		// Add asLink method to file object
		fileObj.asLink = () => {
			const path = context.file.path || "";
			const name = context.file.name || path.split("/").pop()?.replace(/\.md$/, "") || "";
			return {
				text: name,
				url: path,
				isLink: true as const,
			};
		};
		evaluationContext.file = fileObj;
	}

	// Build "this" object for embedded bases
	if (context.this) {
		const thisObj: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(context.this)) {
			if (key === "file") {
				// Build nested file object for this.file
				const thisFileObj: Record<string, unknown> = {};
				const thisFile = value as Partial<FileProperties>;
				for (const [fileKey, fileValue] of Object.entries(thisFile)) {
					thisFileObj[fileKey] = wrapValue(fileValue);
				}
				// Add asLink method to this.file
				thisFileObj.asLink = () => {
					const path = thisFile.path || "";
					const name = thisFile.name || path.split("/").pop()?.replace(/\.md$/, "") || "";
					return {
						text: name,
						url: path,
						isLink: true as const,
					};
				};
				thisObj.file = thisFileObj;
			} else {
				thisObj[key] = wrapValue(value);
			}
		}
		evaluationContext.this = thisObj;
	}

	// Build "note" object if provided
	if (context.note) {
		const noteObj: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(context.note)) {
			noteObj[key] = wrapValue(value);
		}
		evaluationContext.note = noteObj;
	}

	// Build formula object - either from already-evaluated values or with lazy evaluation
	if (formulas && Object.keys(formulas).length > 0) {
		// When formula definitions are provided, create getters for lazy evaluation
		const formulaObj: Record<string, unknown> = {};

		for (const [name, formulaStr] of Object.entries(formulas)) {
			// Create a getter that evaluates the formula on access
			Object.defineProperty(formulaObj, name, {
				get: () => {
					// Check for circular dependency
					if (evaluationStack.includes(name)) {
						throw new CircularDependencyError(name, [...evaluationStack]);
					}

					// Evaluate the referenced formula
					const newStack = [...evaluationStack, name];
					return evaluateFormulaInternal(
						formulaStr,
						context,
						formulas,
						newStack,
					);
				},
				enumerable: true,
				configurable: true,
			});
		}

		evaluationContext.formula = formulaObj;
	} else if (context.formula && typeof context.formula === 'object') {
		// When no formula definitions but context has pre-evaluated formula values
		// (e.g., from frontmatter after formulas have been evaluated)
		const formulaObj: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(context.formula)) {
			formulaObj[key] = wrapValue(value);
		}
		evaluationContext.formula = formulaObj;
	}

	return evaluationContext;
};

// =============================================================================
// Formula Evaluation
// =============================================================================

/**
 * List of expr-eval unary operators that can be called as methods.
 * These need to be converted from `obj.method()` to `method(obj)` syntax.
 */
const UNARY_OPS_AS_METHODS = [
	"length",
	"abs",
	"ceil",
	"floor",
	"round",
	"sqrt",
	"sin",
	"cos",
	"tan",
	"asin",
	"acos",
	"atan",
	"log",
	"log10",
	"exp",
	"sign",
	"trunc",
];

/**
 * Preprocess formula to handle syntax differences between spec and expr-eval.
 * - Convert `.method()` calls to `method()` function calls for unary operators
 * - Convert `||` to `or` and `&&` to `and` to fix operator precedence issues
 *   (expr-eval's `||` with concatenate:true has higher precedence than `==`)
 */
const preprocessFormula = (formula: string): string => {
	let processed = formula;

	// Convert || to 'or' and && to 'and' to fix precedence issues
	// The || operator in expr-eval with concatenate:true binds tighter than ==
	// which causes "a == b || c == d" to parse as "a == (b || c) == d"
	// Using 'or' and 'and' keywords gives correct precedence
	processed = processed.replace(/\|\|/g, " or ");
	processed = processed.replace(/&&/g, " and ");

	// Build regex pattern for all unary ops as methods
	const opsPattern = UNARY_OPS_AS_METHODS.join("|");

	// Match patterns like `identifier.method()` or `identifier.property.method()`
	// The method must NOT be followed by any non-paren character (to catch both `.method` and `.method()`)
	// Group 1: the expression before the dot
	// Group 2: the method name
	// This handles: `foo.round()`, `foo.bar.round()`, `formula.Owned.round()`
	const methodCallPattern = new RegExp(
		`(\\b[a-zA-Z_][a-zA-Z0-9_]*(?:\\.[a-zA-Z_][a-zA-Z0-9_]*)*?)\\.(${opsPattern})\\(\\)`,
		"g",
	);

	// Convert method calls: `obj.round()` -> `round(obj)`
	processed = processed.replace(methodCallPattern, "$2($1)");

	// Match property access (without parens) for methods like `.length`
	const propertyAccessPattern = new RegExp(
		`(\\b[a-zA-Z_][a-zA-Z0-9_]*(?:\\.[a-zA-Z_][a-zA-Z0-9_]*)*?)\\.(${opsPattern})\\b(?!\\s*\\()`,
		"g",
	);

	// Convert property access: `obj.length` -> `length(obj)`
	processed = processed.replace(propertyAccessPattern, "$2($1)");

	return processed;
};

/**
 * Internal evaluation function with circular dependency tracking.
 */
const evaluateFormulaInternal = (
	formula: string,
	context: FormulaContext,
	formulas: Record<string, string>,
	evaluationStack: string[],
): unknown => {
	if (!formula || formula.trim() === "") {
		return null;
	}

	const parser = createParser();

	// Preprocess the formula to handle syntax differences
	const processedFormula = preprocessFormula(formula);

	// Parse the formula
	let expression: Expression;
	try {
		expression = parser.parse(processedFormula);
	} catch (error) {
		throw new FormulaError(
			`Failed to parse formula: ${(error as Error).message}`,
			formula,
			error,
		);
	}

	// Build evaluation context
	const evaluationContext = buildEvaluationContext(
		context,
		formulas,
		evaluationStack,
	);

	// Evaluate the expression
	try {
		const result = expression.evaluate(evaluationContext as Value);
		return result;
	} catch (error) {
		if (error instanceof FormulaError) {
			throw error;
		}
		// If variable is undefined, silently return undefined instead of crashing
		const errorMessage = (error as Error).message || String(error);
		if (errorMessage.includes('undefined variable')) {
			return undefined;
		}
		throw new FormulaError(
			`Failed to evaluate formula: ${errorMessage}`,
			formula,
			error,
		);
	}
};

/**
 * Evaluate a formula string in the given context.
 *
 * @param formula - The formula string to evaluate
 * @param context - The context containing note properties and file metadata
 * @param allFormulas - Optional record of all formula definitions for inter-formula references
 * @returns The evaluated result (can be any type)
 * @throws FormulaError if the formula is invalid or evaluation fails
 * @throws CircularDependencyError if a circular formula reference is detected
 *
 * @example
 * // Basic arithmetic
 * evaluateFormula("price * quantity", { price: 10, quantity: 5 }) // 50
 *
 * @example
 * // String manipulation
 * evaluateFormula("file.name.lower()", { file: { name: "Hello" } }) // "hello"
 *
 * @example
 * // Date arithmetic
 * evaluateFormula("start_date + '2w'", { start_date: new Date() }) // Date 2 weeks from now
 *
 * @example
 * // Conditional logic
 * evaluateFormula("if(status == 'Done', 'Complete', 'In Progress')", { status: "Done" })
 */
export const evaluateFormula = (
	formula: string,
	context: FormulaContext,
	allFormulas?: Record<string, string>,
): unknown => {
	// Use provided formulas or extract from context if present
	let formulaDefinitions: Record<string, string> = {};

	if (allFormulas) {
		formulaDefinitions = allFormulas;
	} else if (context.formula) {
		for (const [key, value] of Object.entries(context.formula)) {
			if (typeof value === "string") {
				formulaDefinitions[key] = value;
			}
		}
	}

	return evaluateFormulaInternal(formula, context, formulaDefinitions, []);
};

/**
 * Validate a formula string without evaluating it.
 *
 * @param formula - The formula string to validate
 * @returns true if the formula is syntactically valid
 * @throws FormulaError if the formula has syntax errors
 */
export const validateFormula = (formula: string): boolean => {
	if (!formula || formula.trim() === "") {
		return true;
	}

	const parser = createParser();

	try {
		parser.parse(formula);
		return true;
	} catch (error) {
		throw new FormulaError(
			`Invalid formula syntax: ${(error as Error).message}`,
			formula,
			error,
		);
	}
};

/**
 * Get all property references used in a formula.
 * Useful for dependency tracking.
 *
 * @param formula - The formula string to analyze
 * @returns Array of property names referenced in the formula
 */
export const getFormulaReferences = (formula: string): string[] => {
	if (!formula || formula.trim() === "") {
		return [];
	}

	const parser = createParser();

	try {
		const expression = parser.parse(formula);
		return expression.variables();
	} catch {
		return [];
	}
};

/**
 * Check if a formula has any circular dependencies.
 *
 * @param formulaName - Name of the formula to check
 * @param formulas - All formula definitions
 * @returns true if there are no circular dependencies
 * @throws CircularDependencyError if a circular reference is detected
 */
export const checkCircularDependencies = (
	formulaName: string,
	formulas: Record<string, string>,
): boolean => {
	const visited = new Set<string>();
	const stack: string[] = [];

	const visit = (name: string): void => {
		if (stack.includes(name)) {
			throw new CircularDependencyError(name, [...stack]);
		}

		if (visited.has(name)) {
			return;
		}

		stack.push(name);
		visited.add(name);

		const formula = formulas[name];
		if (formula) {
			const refs = getFormulaReferences(formula);

			// Check for formula.* references
			for (const ref of refs) {
				if (ref === "formula") {
					// Need to parse more carefully for formula.X references
					const formulaRefMatch = formula.match(/formula\.(\w+)/g);
					if (formulaRefMatch) {
						for (const match of formulaRefMatch) {
							const refName = match.replace("formula.", "");
							if (formulas[refName]) {
								visit(refName);
							}
						}
					}
				}
			}
		}

		stack.pop();
	};

	visit(formulaName);
	return true;
};
