-- PRACTICE HUB · MySQL 8 · demo data only
CREATE DATABASE IF NOT EXISTS practice_hub CHARACTER SET utf8mb4;
USE practice_hub;
CREATE TABLE companies(id INT PRIMARY KEY AUTO_INCREMENT,name VARCHAR(120) NOT NULL,city VARCHAR(80),focus VARCHAR(120),demo BOOLEAN DEFAULT TRUE);
CREATE TABLE students(id INT PRIMARY KEY AUTO_INCREMENT,full_name VARCHAR(160) NOT NULL,institution VARCHAR(180),specialty VARCHAR(120),course TINYINT,email VARCHAR(180) UNIQUE);
CREATE TABLE placements(id INT PRIMARY KEY AUTO_INCREMENT,company_id INT NOT NULL,title VARCHAR(160),category VARCHAR(80),weeks TINYINT,format ENUM('Remote','Hybrid','Office'),stipend_som INT DEFAULT 0,FOREIGN KEY(company_id) REFERENCES companies(id));
CREATE TABLE applications(id INT PRIMARY KEY AUTO_INCREMENT,student_id INT NOT NULL,placement_id INT NOT NULL,status ENUM('New','Review','Invited','Closed') DEFAULT 'New',applied_at DATE,FOREIGN KEY(student_id) REFERENCES students(id),FOREIGN KEY(placement_id) REFERENCES placements(id),UNIQUE(student_id,placement_id));
INSERT INTO companies(name,city,focus) VALUES ('Northstar Digital','Бишкек','Веб-разработка'),('BrightStack','Ош','Python и API'),('Data Orchard','Удалённо','Аналитика данных');
INSERT INTO placements(company_id,title,category,weeks,format,stipend_som) VALUES (1,'Frontend практикант','Веб-разработка',8,'Hybrid',25000),(2,'Python практикант','Python-разработка',10,'Remote',30000),(3,'Младший аналитик','Аналитика данных',6,'Remote',0);
-- Report: open opportunities and application counts
SELECT p.title,c.name,COUNT(a.id) AS applications FROM placements p JOIN companies c ON c.id=p.company_id LEFT JOIN applications a ON a.placement_id=p.id GROUP BY p.id,c.name;