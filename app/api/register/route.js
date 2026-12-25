import { connectMongoDB } from "@/lib/mongodb";
import User from "@/models/user";
import bcrypt from "bcryptjs";

export async function POST(req) {
  try {
    const { name, phoneNumber, password } = await req.json();

    if (!name || !phoneNumber || !password) {
      return Response.json(
        { message: "Бүх талбарыг бөглөнө үү." },
        { status: 400 }
      );
    }

    await connectMongoDB();

    const existingUser = await User.findOne({ phoneNumber });

    if (existingUser) {
      return Response.json(
        { message: "Энэ утасны дугаар бүртгэлтэй байна." },
        { status: 409 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      phoneNumber,
      password: hashedPassword,
    });

    return Response.json(
      {
        message: "Бүртгэл амжилттай.",
        user: {
          id: user._id,
          name: user.name,
          phoneNumber: user.phoneNumber,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);

    return Response.json(
      { message: "Серверийн алдаа" },
      { status: 500 }
    );
  }
}