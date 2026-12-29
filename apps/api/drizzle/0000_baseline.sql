-- Migracja bazowa. Odpowiada schematowi z poprzedniej wersji aplikacji (legacy/src/store.js),
-- więc ma "IF NOT EXISTS": na istniejącej bazie nic nie zmienia, na nowej tworzy tabele.
-- Plik został po wygenerowaniu ręcznie poprawiony, zanim trafił do jakiejkolwiek bazy.
CREATE TABLE IF NOT EXISTS `angels` (
	`id` text PRIMARY KEY NOT NULL,
	`height` integer NOT NULL,
	`color` text NOT NULL,
	`material` text NOT NULL,
	`kind` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `images` (
	`id` text PRIMARY KEY NOT NULL,
	`angel_id` text NOT NULL,
	`seq` integer NOT NULL,
	`file` text NOT NULL,
	`type` text NOT NULL,
	FOREIGN KEY (`angel_id`) REFERENCES `angels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `images_angel_id_seq_unique` ON `images` (`angel_id`,`seq`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
