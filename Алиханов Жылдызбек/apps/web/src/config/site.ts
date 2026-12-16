/** Платформанын ээсинин байланыштары — бир жерден өзгөртүлөт */
export const SITE = {
  name: "AjybekBooking",
  phone: "+996704003306",
  phoneDisplay: "+996 704 003 306",
  instagram: "zhyldyzbekalikhanov",
  get instagramUrl() {
    return `https://www.instagram.com/${this.instagram}/`;
  },
  get whatsappUrl() {
    return `https://wa.me/${this.phone.replace(/\D/g, "")}?text=${encodeURIComponent("Салам! AjybekBooking боюнча жазып жатам.")}`;
  },
};
