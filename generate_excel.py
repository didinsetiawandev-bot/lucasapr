import openpyxl

def main():
    wb = openpyxl.Workbook()
    default_sheet = wb.active
    wb.remove(default_sheet)

    # 1. Identity
    ws_identity = wb.create_sheet(title="identity")
    ws_identity.append(["key", "value"])
    ws_identity.append(["name", "Lucah Sabrina Puspa Ratih"])
    ws_identity.append(["nickname", "Sabrina"])
    ws_identity.append(["university", "Universitas Diponegoro"])
    ws_identity.append(["faculty", "Fakultas Ekonomika dan Bisnis"])
    ws_identity.append(["major", "S1 Akuntansi"])
    ws_identity.append(["semester", "Semester 2"])
    ws_identity.append(["location", "Semarang, Jawa Tengah"])
    ws_identity.append(["hometown", "Jember, East Java"])
    ws_identity.append(["email", "lucahsabrina@students.undip.ac.id"])
    ws_identity.append(["bio", "Saya Sabrina, mahasiswi Akuntansi semester 2 di Universitas Diponegoro. Saya percaya bahwa angka adalah bahasa universal, dan saya belajar membacanya setiap hari — dengan presisi, dengan rasa penasaran, dan dengan semangat yang tidak padam."])
    ws_identity.append(["cv_url", "#"])

    # 2. Skills
    ws_skills = wb.create_sheet(title="skills")
    ws_skills.append(["name", "category"])
    ws_skills.append(["Akuntansi Dasar & Jurnal", "hard"])
    ws_skills.append(["Microsoft Excel", "hard"])
    ws_skills.append(["Penyusunan Laporan Keuangan", "hard"])
    ws_skills.append(["MYOB / Software Akuntansi", "hard"])
    ws_skills.append(["Analisis Data Keuangan", "hard"])
    ws_skills.append(["Perpajakan Dasar", "hard"])
    ws_skills.append(["Teliti & Detail-Oriented", "soft"])
    ws_skills.append(["Pemikiran Analitis", "soft"])
    ws_skills.append(["Manajemen Waktu", "soft"])
    ws_skills.append(["Kerja Tim", "soft"])
    ws_skills.append(["Komunikasi Efektif", "soft"])
    ws_skills.append(["Problem Solving", "soft"])

    # 3. Achievements
    ws_achievements = wb.create_sheet(title="achievements")
    ws_achievements.append(["title", "issuer", "year", "description", "type", "image"])
    ws_achievements.append(["Nilai A Pengantar Akuntansi I", "FEB Universitas Diponegoro", "2024", "Meraih nilai tertinggi pada mata kuliah inti akuntansi di semester pertama.", "prestasi", ""])
    ws_achievements.append(["Peserta Aktif HIMAKSI UNDIP", "Himpunan Mahasiswa Akuntansi UNDIP", "2024", "Bergabung sebagai anggota aktif divisi akademik organisasi mahasiswa akuntansi.", "prestasi", ""])
    ws_achievements.append(["Workshop Microsoft Excel untuk Akuntansi", "Lembaga Pengembangan Kompetensi UNDIP", "2024", "Menyelesaikan pelatihan intensif Excel tingkat lanjut untuk analisis keuangan.", "sertifikat", ""])

    # 4. Experience
    ws_experience = wb.create_sheet(title="experience")
    ws_experience.append(["month", "year", "end_month", "end_year", "title", "role", "org", "type", "location", "description", "skills_used", "images", "certificate"])
    ws_experience.append(["Januari", "2025", "", "Present", "Z Foundation", "Financial Director", "Z Foundation", "Organisasi", "Remote", "- Mengelola alokasi anggaran program kerja nasional.\n- Menyusun laporan realisasi anggaran bulanan.", "Manajemen Anggaran, Analisis Data, Microsoft Excel", "https://drive.google.com/drive/folders/1biQo6dwcoQaG1voTRTNX9aHzmSQpfTgz?usp=sharing", ""])
    ws_experience.append(["Maret", "2024", "Desember", "2024", "HIMAKSI UNDIP", "Staff PSDM", "Kamadiksi KIPK FEB UNDIP", "Kepanitiaan", "Semarang", "- Menyelenggarakan program pengayaan kapasitas mahasiswa.\n- Berperan sebagai fasilitator kegiatan.", "Kerja Tim, Problem Solving", "", ""])
    ws_experience.append(["", "2025", "", "2025", "Asisten Belajar Mandiri", "Tutor Sukarela", "FEB Universitas Diponegoro", "Pengalaman", "Semarang", "Mendampingi pemahaman akuntansi siklus dasar mahasiswa baru.", "Komunikasi, Akuntansi Dasar", "", ""])
    ws_experience.append(["", "2024", "", "2024", "Panitia Business Plan", "Staff Acara", "Business Plan Competition", "Kepanitiaan", "Semarang", "Mengoordinir susunan agenda acara kompetensi.", "Manajemen Waktu, Komunikasi", "", ""])
    ws_experience.append(["", "2023", "", "2023", "Deputy Director", "Direktorat Fasilitasi", "Perhimpunan Pelajar Sains Nasional (PPSN)", "Organisasi", "Nasional", "Mengoordinasi program fasilitasi tingkat nasional.", "Kepemimpinan, Manajemen Program", "", ""])
    ws_experience.append(["", "2023", "", "2023", "Ketua OSIS", "President of Student Council", "SMAN 2 Jember", "Organisasi", "Jember", "Memimpin program kerja siswa tingkat sekolah.", "Kepemimpinan, Manajemen Tim", "", ""])
    ws_experience.append(["", "2022", "", "2023", "Wakil Ketua OSIS", "Vice President", "SMAN 2 Jember", "Organisasi", "Jember", "Mendampingi program kerja kesiswaan.", "Kerja Tim, Kepemimpinan", "", ""])
    ws_experience.append(["", "2023", "", "2023", "Guest Speaker", "Narasumber Dialog", "Radio Republik Indonesia (RRI)", "Pengalaman", "Jember", "Berbicara sebagai pemilih pemula Pemilu 2024.", "Public Speaking", "", ""])
    ws_experience.append(["", "2022", "", "2022", "Estrada", "Anggota Aktif", "English Training of SMADA", "Pengalaman", "Jember", "Pelatihan kompetensi bahasa Inggris.", "Bahasa Inggris", "", ""])

    # 5. Social
    ws_social = wb.create_sheet(title="social")
    ws_social.append(["platform", "url", "label"])
    ws_social.append(["linkedin", "https://www.linkedin.com/in/lspusparatih/", "LinkedIn"])
    ws_social.append(["github", "https://github.com/lspusparatih", "GitHub"])
    ws_social.append(["email", "mailto:lucahsabrina@students.undip.ac.id", "Email"])

    filename = "C:/portofolios-web/lucasapr/portfolio_template_v2.xlsx"
    wb.save(filename)
    print(f"Excel file successfully created at: {filename}")

if __name__ == "__main__":
    main()
